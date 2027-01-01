import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  savePageAction: vi.fn(),
  uploadSiteVideo: vi.fn(),
}));

vi.mock("@/app/admin/actions/pages", () => ({
  savePageAction: mocks.savePageAction,
}));
vi.mock("@/app/admin/actions/storefront-href", () => ({
  searchStorefrontHrefsAction: vi.fn(async () => ({ segments: [] })),
}));
vi.mock("@/components/admin/shared/upload-site-video", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/components/admin/shared/upload-site-video")>();
  return { ...actual, uploadSiteVideo: mocks.uploadSiteVideo };
});

import { PageEditor } from "@/components/admin/pages/page-editor-form";
import type { SavedPagePayload } from "@/app/admin/actions/pages";

const currentVideo = "/media/uploads/videos/pageHero/old-hero.mp4";

function homePage(): SavedPagePayload {
  return {
    id: "home-page",
    createdAt: new Date("2026-01-01"),
    updatedAt: new Date("2026-01-02"),
    slug: "home",
    title: "Home",
    excerpt: null,
    seoTitle: null,
    seoDescription: null,
    content: {
      heroVideo: currentVideo,
      heroImage: "/media/uploads/pages/hero.webp",
    },
    status: "PUBLISHED",
    visibility: "PUBLIC",
    shopifyPageId: null,
    shopifyHandle: null,
    translations: [],
  };
}

describe("PageEditor video upload on save", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("URL", {
      ...URL,
      createObjectURL: vi.fn(() => "blob:media-preview"),
      revokeObjectURL: vi.fn(),
    });
  });

  it("keeps the current video when the upload fails", async () => {
    const user = userEvent.setup();
    mocks.uploadSiteVideo.mockRejectedValue(new Error("Video upload failed. Nothing changed."));
    const { container } = render(<PageEditor page={homePage()} />);

    const input = container.querySelector('[data-component="AdminMediaField"] input[type="file"]') as HTMLInputElement;
    await user.upload(input, new File(["fake-video"], "hero.mp4", { type: "video/mp4" }));
    await user.click(screen.getAllByRole("button", { name: "Save page" })[0]);
    await user.click((await screen.findAllByRole("button", { name: "Save page" })).at(-1)!);

    await waitFor(() => {
      expect(mocks.uploadSiteVideo).toHaveBeenCalled();
    });
    expect(mocks.savePageAction).not.toHaveBeenCalled();
    expect(container.querySelector('input[name="heroVideo"]')).toHaveAttribute("value", currentVideo);
    expect(screen.getByText(/nothing changed/i)).toBeInTheDocument();
  });

  it("closes the confirmation dialog before upload and keeps Cancel available", async () => {
    const user = userEvent.setup();
    let finishUpload: ((value: { url: string }) => void) | undefined;
    mocks.uploadSiteVideo.mockImplementation(() => new Promise((resolve) => {
      finishUpload = resolve;
    }));
    mocks.savePageAction.mockResolvedValue({ success: "Page updated.", page: homePage() });
    render(<PageEditor page={homePage()} />);

    const input = document.querySelector('[data-component="AdminMediaField"] input[type="file"]') as HTMLInputElement;
    await user.upload(input, new File(["fake-video"], "hero.mp4", { type: "video/mp4" }));
    await user.click(screen.getAllByRole("button", { name: "Save page" })[0]);
    await user.click((await screen.findAllByRole("button", { name: "Save page" })).at(-1)!);

    await waitFor(() => {
      expect(mocks.uploadSiteVideo).toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: "Cancel" })).toBeEnabled();
    expect(screen.getByText(/Uploading video/)).toBeInTheDocument();

    finishUpload?.({ url: "/media/uploads/videos/pageHero/new-hero.mp4" });
    await waitFor(() => {
      expect(mocks.savePageAction).toHaveBeenCalled();
    });
  });

  it("keeps a chosen photo and a chosen video on save", async () => {
    const user = userEvent.setup();
    mocks.uploadSiteVideo.mockResolvedValue({ url: "/media/uploads/videos/pageHero/new-hero.mp4" });
    mocks.savePageAction.mockImplementation(async (formData: FormData) => ({
      success: "Page updated.",
      page: {
        ...homePage(),
        content: {
          heroVideo: String(formData.get("heroVideo") ?? ""),
          heroImage: "/media/uploads/pages/new-hero.webp",
        },
      },
    }));
    render(<PageEditor page={{ ...homePage(), content: { heroImage: "", heroVideo: "" } }} />);

    const picker = document.querySelector('[data-component="AdminMediaField"] input[type="file"]') as HTMLInputElement;
    await user.upload(picker, new File(["photo"], "hero.webp", { type: "image/webp" }));
    await user.upload(picker, new File(["fake-video"], "hero.mp4", { type: "video/mp4" }));
    await user.click(screen.getAllByRole("button", { name: "Save page" })[0]);
    await user.click((await screen.findAllByRole("button", { name: "Save page" })).at(-1)!);

    await waitFor(() => {
      expect(mocks.savePageAction).toHaveBeenCalled();
    });
    const submitted = mocks.savePageAction.mock.calls[0]?.[0] as FormData;
    const photo = submitted.get("heroImageFile");
    expect(photo).toBeInstanceOf(File);
    expect((photo as File).name).toBe("hero.webp");
    expect(submitted.get("heroVideo")).toBe("/media/uploads/videos/pageHero/new-hero.mp4");
  });
});
