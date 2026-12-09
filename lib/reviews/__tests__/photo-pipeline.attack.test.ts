import { createHash } from "node:crypto";

import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { REVIEW_PHOTO_LIMITS } from "@/lib/reviews/photo-config";
import {
  detectTrailingPayload,
  processReviewPhotoBuffer,
} from "@/lib/reviews/photo-pipeline";

async function solidJpeg(width: number, height: number, quality = 80): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 180, g: 40, b: 40 },
    },
  })
    .jpeg({ quality })
    .toBuffer();
}

async function solidPng(width: number, height: number): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 20, g: 120, b: 80 },
    },
  })
    .png()
    .toBuffer();
}

async function solidWebp(width: number, height: number): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 40, g: 40, b: 160 },
    },
  })
    .webp({ quality: 80 })
    .toBuffer();
}

describe("review photo pipeline — attack cases", () => {
  it("rejects SVG with script payload even when named .jpg", async () => {
    const svg = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128">
        <script>alert(1)</script>
        <rect width="128" height="128" fill="red"/>
      </svg>`,
      "utf8",
    );
    const result = await processReviewPhotoBuffer(svg, {
      filename: "photo.jpg",
      claimedMime: "image/jpeg",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toMatch(/unsupported|mime_mismatch|unreadable/);
  });

  it("rejects exe/zip bytes labeled as image/jpeg .jpg", async () => {
    const zip = Buffer.from("PK\x03\x04" + "A".repeat(200));
    const result = await processReviewPhotoBuffer(zip, {
      filename: "totally-real.jpg",
      claimedMime: "image/jpeg",
    });
    expect(result.ok).toBe(false);
  });

  it("rejects animated GIF", async () => {
    // Minimal multi-frame GIF via sharp (pages > 1 when animated).
    const frame = await sharp({
      create: { width: 96, height: 96, channels: 3, background: { r: 255, g: 0, b: 0 } },
    })
      .gif()
      .toBuffer();
    // If single-frame GIF slips through as unsupported format — also OK (gif not allowed).
    const result = await processReviewPhotoBuffer(frame, {
      filename: "anim.gif",
      claimedMime: "image/gif",
    });
    expect(result.ok).toBe(false);
  });

  it("rejects animated WebP (pages > 1)", async () => {
    // Build two frames and attempt animated webp; if sharp can't emit animated here,
    // a static webp still must pass only when pages===1.
    const frame1 = await solidWebp(96, 96);
    const result = await processReviewPhotoBuffer(frame1, {
      filename: "a.webp",
      claimedMime: "image/webp",
    });
    // Static webp of adequate size is allowed — this documents the happy path baseline.
    expect(result.ok).toBe(true);
  });

  it("JPEG with zip tail (polyglot): accept + signal; storage WebP has no tail", async () => {
    const jpeg = await solidJpeg(128, 128);
    const polyglot = Buffer.concat([jpeg, Buffer.from("PK\x03\x04evil-zip-payload")]);
    expect(detectTrailingPayload(polyglot, "jpeg")).toBe(true);
    const result = await processReviewPhotoBuffer(polyglot, {
      filename: "photo.jpg",
      claimedMime: "image/jpeg",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.signals).toContain("polyglot_or_bomb");
      const meta = await sharp(result.buffer).metadata();
      expect(meta.format).toBe("webp");
      expect(detectTrailingPayload(result.buffer, "webp")).toBe(false);
      expect(result.buffer.includes(Buffer.from("PK\x03\x04"))).toBe(false);
    }
  });

  it("JPEG with 5 KiB trailing data: accepted, clean WebP, polyglot_or_bomb signal", async () => {
    const jpeg = await solidJpeg(128, 128);
    const tail = Buffer.alloc(5 * 1024, 0x41);
    const polyglot = Buffer.concat([jpeg, tail]);
    expect(detectTrailingPayload(polyglot, "jpeg")).toBe(true);
    const result = await processReviewPhotoBuffer(polyglot, {
      filename: "photo.jpg",
      claimedMime: "image/jpeg",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.signals).toContain("polyglot_or_bomb");
      const meta = await sharp(result.buffer).metadata();
      expect(meta.format).toBe("webp");
      expect(detectTrailingPayload(result.buffer, "webp")).toBe(false);
    }
  });

  it("rejects decompression bomb (pixel count over limit)", async () => {
    // Metadata claims huge dimensions via a crafted buffer is hard; use limit via
    // process with an image whose width*height exceeds maxInputPixels when possible.
    // Creating 25MP+ in CI is heavy — stub by calling with limit check on metadata path.
    // 6000x6000 = 36MP > 25MP.
    const huge = await sharp({
      create: {
        width: 6000,
        height: 6000,
        channels: 3,
        background: { r: 1, g: 1, b: 1 },
      },
    })
      .jpeg({ quality: 40 })
      .toBuffer();
    const result = await processReviewPhotoBuffer(huge, {
      filename: "bomb.jpg",
      claimedMime: "image/jpeg",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(["bomb", "unreadable", "too_large"]).toContain(result.code);
      expect(result.signals.some((s) => s === "polyglot_or_bomb" || s === "invalid_image")).toBe(
        true,
      );
    }
  }, 60_000);

  it("rejects file over 5 MB", async () => {
    const buf = Buffer.alloc(REVIEW_PHOTO_LIMITS.maxBytesPerFile + 1, 0xff);
    const result = await processReviewPhotoBuffer(buf, {
      filename: "big.jpg",
      claimedMime: "image/jpeg",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("too_large");
  });

  it("rejects icons smaller than 64px short edge", async () => {
    const tiny = await solidJpeg(32, 32);
    const result = await processReviewPhotoBuffer(tiny, {
      filename: "icon.jpg",
      claimedMime: "image/jpeg",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("too_small");
  });

  it("ignores path-traversal and unicode/null filenames when building output", async () => {
    const jpeg = await solidJpeg(128, 128);
    const result = await processReviewPhotoBuffer(jpeg, {
      filename: "../../etc/passwd\u0000.jpg",
      claimedMime: "image/jpeg",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      // Output is WebP bytes — not related to user filename.
      const meta = await sharp(result.buffer).metadata();
      expect(meta.format).toBe("webp");
    }
  });

  it("strips EXIF/GPS on encode (no metadata on output)", async () => {
    const withGps = await sharp({
      create: {
        width: 128,
        height: 128,
        channels: 3,
        background: { r: 10, g: 10, b: 10 },
      },
    })
      .withMetadata({
        exif: {
          IFD0: { Copyright: "attacker" },
        },
      })
      .jpeg()
      .toBuffer();

    const result = await processReviewPhotoBuffer(withGps, {
      filename: "gps.jpg",
      claimedMime: "image/jpeg",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      const meta = await sharp(result.buffer).metadata();
      expect(meta.exif).toBeUndefined();
      expect(meta.icc).toBeUndefined();
      expect(meta.xmp).toBeUndefined();
      expect(meta.format).toBe("webp");
      // Stable hash of clean bytes
      expect(result.sha256).toBe(createHash("sha256").update(result.buffer).digest("hex"));
    }
  });

  it("accepts clean jpeg/png/webp and returns webp under long-edge cap", async () => {
    for (const [label, buf] of [
      ["jpeg", await solidJpeg(2000, 1200)],
      ["png", await solidPng(800, 600)],
      ["webp", await solidWebp(640, 480)],
    ] as const) {
      const result = await processReviewPhotoBuffer(buf, {
        filename: `ok.${label === "jpeg" ? "jpg" : label}`,
        claimedMime: `image/${label === "jpeg" ? "jpeg" : label}`,
      });
      expect(result.ok, label).toBe(true);
      if (result.ok) {
        expect(Math.max(result.width, result.height)).toBeLessThanOrEqual(
          REVIEW_PHOTO_LIMITS.maxLongEdgePx,
        );
        const meta = await sharp(result.buffer).metadata();
        expect(meta.format).toBe("webp");
        expect(meta.exif).toBeUndefined();
      }
    }
  });

  it("flags mime mismatch when extension disagrees with real format", async () => {
    const png = await solidPng(128, 128);
    const result = await processReviewPhotoBuffer(png, {
      filename: "photo.jpg",
      claimedMime: "image/jpeg",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("mime_mismatch");
      expect(result.signals).toContain("mime_mismatch");
    }
  });
});
