import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCurrentAdminSession: vi.fn(),
  upsertAsset: vi.fn(),
  send: vi.fn(),
}));

vi.mock("@/lib/auth/admin-session", () => ({
  getCurrentAdminSession: mocks.getCurrentAdminSession,
}));

vi.mock("@/lib/db", () => ({
  db: {
    mediaAsset: {
      upsert: mocks.upsertAsset,
    },
  },
}));

vi.mock("@/lib/s3", () => ({
  getS3: () => ({ send: mocks.send }),
  getS3Bucket: () => "synarava-media",
  getS3PublicUrl: (key: string) => `/media/${key}`,
}));

import { POST } from "../route";

function request(body: FormData) {
  return { formData: async () => body } as Request;
}

function videoFile(name: string, type: string, bytes = 12) {
  return new File([new Uint8Array(bytes)], name, { type });
}

describe("POST /admin/api/videos", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCurrentAdminSession.mockResolvedValue({ username: "admin" });
    mocks.send.mockResolvedValue({});
    mocks.upsertAsset.mockResolvedValue({});
  });

  it("rejects a request without an admin session", async () => {
    mocks.getCurrentAdminSession.mockResolvedValue(null);
    const body = new FormData();
    body.set("slot", "pageHero");
    body.set("file", videoFile("hero.mp4", "video/mp4"));

    const response = await POST(request(body));

    expect(response.status).toBe(401);
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it("rejects a file over 100 MB", async () => {
    const body = new FormData();
    body.set("slot", "pageHero");
    body.set("file", videoFile("hero.mp4", "video/mp4", 100 * 1024 * 1024 + 1));

    const response = await POST(request(body));
    const payload = await response.json();

    expect(response.status).toBe(400);
    expect(payload.error).toMatch(/100 MB/);
    expect(payload.error).toMatch(/nothing changed/i);
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it("rejects a file that is not MP4 or WebM", async () => {
    const body = new FormData();
    body.set("slot", "pageHero");
    body.set("file", videoFile("hero.mov", "video/quicktime"));

    const response = await POST(request(body));
    const payload = await response.json();

    expect(response.status).toBe(400);
    expect(payload.error).toMatch(/MP4 or WebM/);
    expect(payload.error).toMatch(/nothing changed/i);
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it("rejects an unknown slot", async () => {
    const body = new FormData();
    body.set("slot", "homeBeads");
    body.set("file", videoFile("hero.mp4", "video/mp4"));

    const response = await POST(request(body));
    const payload = await response.json();

    expect(response.status).toBe(400);
    expect(payload.error).toMatch(/slot/i);
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it("uploads an allowed video and returns its URL without writing page content", async () => {
    const body = new FormData();
    body.set("slot", "pageHero");
    body.set("file", videoFile("hero.mp4", "video/mp4"));

    const response = await POST(request(body));
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.url).toMatch(/^\/media\/uploads\/videos\/pageHero\//);
    expect(mocks.send).toHaveBeenCalled();
    expect(mocks.upsertAsset).toHaveBeenCalled();
  });
});
