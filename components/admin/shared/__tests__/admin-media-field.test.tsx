import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AdminMediaField } from "@/components/synarava-cms";

describe("AdminMediaField", () => {
  beforeEach(() => {
    vi.stubGlobal("URL", {
      ...URL,
      createObjectURL: vi.fn(() => "blob:media-preview"),
      revokeObjectURL: vi.fn(),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("accepts a photo or a video in one control", () => {
    render(
      <AdminMediaField
        photoName="heroImageFile"
        videoUrlName="heroVideo"
        currentPhotoUrl="/media/uploads/pages/hero.webp"
        photoAlt="Home hero"
      />,
    );

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input.accept).toMatch(/image/);
    expect(input.accept).toMatch(/video|mp4|webm/);
    expect(screen.getByRole("button", { name: "Replace" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove" })).toBeInTheDocument();
    expect(document.querySelector('[data-component="ImageFileField"]')).toBeNull();
    expect(document.querySelector('[data-component="AdminVideoField"]')).toBeNull();
    expect(document.querySelector('[aria-hidden="true"] button')).toBeNull();
  });

  it("keeps a chosen photo when a video is chosen afterwards", async () => {
    const user = userEvent.setup();
    render(
      <form>
        <AdminMediaField
          photoName="heroImageFile"
          videoUrlName="heroVideo"
          allowPhoto
        />
      </form>,
    );

    const picker = document.querySelector('[data-component="AdminMediaField"] input[type="file"]:not([name])') as HTMLInputElement;
    await user.upload(picker, new File(["photo"], "hero.webp", { type: "image/webp" }));
    await user.upload(picker, new File(["video"], "hero.mp4", { type: "video/mp4" }));

    const photoInput = document.querySelector('input[name="heroImageFile"]') as HTMLInputElement;
    expect(photoInput.files?.[0]?.name).toBe("hero.webp");
    expect(screen.getByText("Shown while the video loads or if it can't play")).toBeInTheDocument();
  });

  it("shows a video preview with poster controls after a video is chosen", async () => {
    const user = userEvent.setup();
    render(
      <AdminMediaField
        photoName="heroImageFile"
        videoUrlName="heroVideo"
        currentPhotoUrl="/media/uploads/pages/hero.webp"
        photoAlt="Home hero"
        allowPhoto
      />,
    );

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(input, new File(["fake-video"], "hero.mp4", { type: "video/mp4" }));

    expect(screen.getByText(/Video/)).toBeInTheDocument();
    expect(screen.getByText("Shown while the video loads or if it can't play")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Change" })).toBeInTheDocument();
  });

  it("asks for a photo when a video has no poster", async () => {
    const user = userEvent.setup();
    render(
      <AdminMediaField
        photoName="heroImageFile"
        videoUrlName="heroVideo"
        allowPhoto
      />,
    );

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(input, new File(["fake-video"], "hero.mp4", { type: "video/mp4" }));

    expect(screen.getByText(/add one/i)).toBeInTheDocument();
  });

  it("keeps remove reversible until save and keeps the photo when the video is removed", async () => {
    const user = userEvent.setup();
    render(
      <AdminMediaField
        photoName="heroImageFile"
        videoUrlName="heroVideo"
        removeVideoFieldName="removeHeroVideo"
        currentVideoUrl="/media/uploads/videos/pageHero/hero.mp4"
        currentPhotoUrl="/media/uploads/pages/hero.webp"
        photoAlt="Home hero"
        allowPhoto
      />,
    );

    await user.click(screen.getByRole("button", { name: "Remove" }));
    expect(screen.getByText(/will be removed when you press Save/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Undo" })).toBeInTheDocument();
    expect(document.querySelector('input[name="removeHeroVideo"]')).toHaveAttribute("value", "1");

    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(document.querySelector('input[name="removeHeroVideo"]')).toHaveAttribute("value", "0");
    expect(screen.queryByText(/will be removed when you press Save/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Remove" }));
    expect(document.querySelector(".adm-media-field__frame img")).toHaveAttribute(
      "src",
      "/media/uploads/pages/hero.webp",
    );
    expect(document.querySelector('input[name="heroVideo"]')).toHaveAttribute("value", "");
  });
});
