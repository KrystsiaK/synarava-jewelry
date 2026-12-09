import { createHash } from "node:crypto";

import sharp, { type Metadata as SharpMetadata } from "sharp";

import {
  REVIEW_PHOTO_LIMITS,
  type ReviewUploadSignalType,
} from "@/lib/reviews/photo-config";

export type ReviewPhotoProcessOk = {
  ok: true;
  buffer: Buffer;
  width: number;
  height: number;
  bytes: number;
  sha256: string;
  detectedFormat: "jpeg" | "png" | "webp";
  signals: ReviewUploadSignalType[];
};

export type ReviewPhotoProcessErr = {
  ok: false;
  code:
    | "too_large"
    | "unsupported"
    | "animated"
    | "too_small"
    | "bomb"
    | "polyglot"
    | "unreadable"
    | "mime_mismatch";
  signals: ReviewUploadSignalType[];
};

export type ReviewPhotoProcessResult = ReviewPhotoProcessOk | ReviewPhotoProcessErr;

const ALLOWED = new Set(REVIEW_PHOTO_LIMITS.allowedFormats);

function extensionHint(filename: string): string | null {
  const base = filename.split(/[/\\]/).pop() ?? "";
  const cleaned = base.replace(/\0/g, "");
  const match = /\.([a-z0-9]+)$/i.exec(cleaned);
  return match ? match[1]!.toLowerCase() : null;
}

function claimedFormatFromMime(mime: string | undefined): string | null {
  if (!mime) return null;
  const normalized = mime.trim().toLowerCase();
  if (normalized === "image/jpg" || normalized === "image/jpeg") return "jpeg";
  if (normalized === "image/png") return "png";
  if (normalized === "image/webp") return "webp";
  if (normalized === "image/gif") return "gif";
  if (normalized === "image/svg+xml") return "svg";
  if (normalized === "image/avif") return "avif";
  if (normalized === "image/heic" || normalized === "image/heif") return "heic";
  if (normalized === "image/tiff") return "tiff";
  return null;
}

function claimedFormatFromExt(ext: string | null): string | null {
  if (!ext) return null;
  if (ext === "jpg" || ext === "jpeg") return "jpeg";
  if (ext === "png") return "png";
  if (ext === "webp") return "webp";
  if (ext === "gif") return "gif";
  if (ext === "svg" || ext === "svgz") return "svg";
  if (ext === "avif") return "avif";
  if (ext === "heic" || ext === "heif") return "heic";
  if (ext === "tif" || ext === "tiff") return "tiff";
  return ext;
}

/**
 * Detect bytes after a well-formed image payload (polyglot / zip-in-tail).
 * Conservative: only flag clear format trailers with non-trivial trailing data.
 */
export function detectTrailingPayload(
  input: Buffer,
  format: "jpeg" | "png" | "webp",
): boolean {
  if (format === "jpeg") {
    // Last EOI marker (FF D9). Ignore a single trailing pad byte some cameras add.
    let eoi = -1;
    for (let i = 0; i < input.length - 1; i += 1) {
      if (input[i] === 0xff && input[i + 1] === 0xd9) eoi = i;
    }
    if (eoi < 0) return false;
    const trailing = input.length - (eoi + 2);
    return trailing > 16;
  }

  if (format === "png") {
    // IEND is 00 00 00 00 49 45 4E 44 + CRC (12 bytes). Find last IEND.
    const marker = Buffer.from([0x49, 0x45, 0x4e, 0x44]);
    let idx = -1;
    for (let i = 0; i <= input.length - 8; i += 1) {
      if (input.compare(marker, 0, 4, i, i + 4) === 0) idx = i;
    }
    if (idx < 0) return false;
    const end = idx + 8; // type + CRC
    return input.length - end > 16;
  }

  // WebP / RIFF
  if (input.length < 12) return false;
  if (input.toString("ascii", 0, 4) !== "RIFF") return false;
  const size = input.readUInt32LE(4);
  const declaredEnd = 8 + size;
  return input.length > declaredEnd + 16;
}

function pixelCount(width?: number, height?: number): number {
  if (!width || !height) return 0;
  return width * height;
}

/**
 * Decode with sharp, reject unsafe inputs, re-encode to clean WebP.
 * Original bytes are never returned / stored — only the re-encoded buffer.
 */
export async function processReviewPhotoBuffer(
  input: Buffer,
  opts: { filename?: string; claimedMime?: string } = {},
): Promise<ReviewPhotoProcessResult> {
  const signals: ReviewUploadSignalType[] = [];

  if (input.byteLength === 0) {
    return { ok: false, code: "unreadable", signals: [...signals, "invalid_image"] };
  }
  if (input.byteLength > REVIEW_PHOTO_LIMITS.maxBytesPerFile) {
    return { ok: false, code: "too_large", signals: [...signals, "invalid_image"] };
  }

  // Hard reject obvious SVG / XML payloads before sharp (sharp may refuse anyway).
  const head = input.subarray(0, Math.min(256, input.length)).toString("utf8").toLowerCase();
  if (head.includes("<svg") || head.includes("<!doctype svg") || head.includes("image/svg")) {
    return { ok: false, code: "unsupported", signals: [...signals, "invalid_image"] };
  }

  let metadata: SharpMetadata;
  try {
    metadata = await sharp(input, {
      failOn: "error",
      limitInputPixels: REVIEW_PHOTO_LIMITS.maxInputPixels,
      sequentialRead: true,
      animated: true,
    }).metadata();
  } catch {
    return { ok: false, code: "unreadable", signals: [...signals, "invalid_image"] };
  }

  const format = metadata.format;
  if (!format || !ALLOWED.has(format as "jpeg" | "png" | "webp")) {
    return { ok: false, code: "unsupported", signals: [...signals, "invalid_image"] };
  }
  const detectedFormat = format as "jpeg" | "png" | "webp";

  const mimeClaim = claimedFormatFromMime(opts.claimedMime);
  const extClaim = claimedFormatFromExt(extensionHint(opts.filename ?? ""));
  if (
    (mimeClaim && mimeClaim !== detectedFormat) ||
    (extClaim &&
      ["jpeg", "png", "webp", "gif", "svg", "avif", "heic", "tiff", "exe", "zip"].includes(
        extClaim,
      ) &&
      extClaim !== detectedFormat)
  ) {
    // Non-image extensions claiming to be images → mismatch + reject.
    if (extClaim && !["jpeg", "png", "webp"].includes(extClaim)) {
      return {
        ok: false,
        code: "mime_mismatch",
        signals: [...signals, "mime_mismatch", "invalid_image"],
      };
    }
    if (mimeClaim && !["jpeg", "png", "webp"].includes(mimeClaim)) {
      return {
        ok: false,
        code: "mime_mismatch",
        signals: [...signals, "mime_mismatch", "invalid_image"],
      };
    }
    if (
      (mimeClaim && mimeClaim !== detectedFormat) ||
      (extClaim && ["jpeg", "png", "webp"].includes(extClaim) && extClaim !== detectedFormat)
    ) {
      signals.push("mime_mismatch");
      return {
        ok: false,
        code: "mime_mismatch",
        signals: [...signals, "invalid_image"],
      };
    }
  }

  const pages = metadata.pages ?? 1;
  if (pages > 1) {
    return { ok: false, code: "animated", signals: [...signals, "invalid_image"] };
  }

  const width = metadata.width ?? 0;
  const height = metadata.height ?? 0;
  const pixels = pixelCount(width, height);
  if (pixels > REVIEW_PHOTO_LIMITS.maxInputPixels) {
    return {
      ok: false,
      code: "bomb",
      signals: [...signals, "polyglot_or_bomb", "invalid_image"],
    };
  }
  if (Math.min(width, height) < REVIEW_PHOTO_LIMITS.minShortEdgePx) {
    return { ok: false, code: "too_small", signals: [...signals, "invalid_image"] };
  }

  if (detectTrailingPayload(input, detectedFormat)) {
    return {
      ok: false,
      code: "polyglot",
      signals: [...signals, "polyglot_or_bomb", "invalid_image"],
    };
  }

  try {
    // Re-encode without withMetadata() — strips EXIF/GPS/ICC.
    const image = sharp(input, {
      failOn: "error",
      limitInputPixels: REVIEW_PHOTO_LIMITS.maxInputPixels,
      sequentialRead: true,
    }).rotate();

    const processed = await image
      .resize({
        width: REVIEW_PHOTO_LIMITS.maxLongEdgePx,
        height: REVIEW_PHOTO_LIMITS.maxLongEdgePx,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({
        quality: REVIEW_PHOTO_LIMITS.webpQuality,
        effort: 4,
        smartSubsample: true,
      })
      .toBuffer({ resolveWithObject: true });

    const outMeta = await sharp(processed.data).metadata();
    if (outMeta.exif || outMeta.icc || outMeta.xmp || outMeta.iptc) {
      // Should never happen without withMetadata — treat as failure.
      return { ok: false, code: "unreadable", signals: [...signals, "invalid_image"] };
    }

    return {
      ok: true,
      buffer: processed.data,
      width: processed.info.width,
      height: processed.info.height,
      bytes: processed.data.byteLength,
      sha256: createHash("sha256").update(processed.data).digest("hex"),
      detectedFormat,
      signals,
    };
  } catch {
    // Sharp throws on pixel limit during decode/transform → bomb signal.
    return {
      ok: false,
      code: "bomb",
      signals: [...signals, "polyglot_or_bomb", "invalid_image"],
    };
  }
}

async function readUploadBytes(file: File): Promise<Buffer> {
  // Node File / undici expose arrayBuffer; some jsdom File shims do not.
  if (typeof file.arrayBuffer === "function") {
    return Buffer.from(await file.arrayBuffer());
  }
  const blob = file as unknown as Blob;
  if (typeof blob.arrayBuffer === "function") {
    return Buffer.from(await blob.arrayBuffer());
  }
  // Last resort for test shims that only keep a Buffer/Uint8Array body.
  const maybe = file as unknown as { _bytes?: Uint8Array; buffer?: ArrayBuffer };
  if (maybe._bytes) return Buffer.from(maybe._bytes);
  if (maybe.buffer) return Buffer.from(maybe.buffer);
  throw new Error("Cannot read upload bytes.");
}

export async function processReviewPhotoFile(file: File): Promise<ReviewPhotoProcessResult> {
  const buffer = await readUploadBytes(file);
  return processReviewPhotoBuffer(buffer, {
    filename: file.name,
    claimedMime: file.type,
  });
}
