import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Link from "next/link";
import { beforeEach, describe, expect, it, vi } from "vitest";

const push = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh: vi.fn() }),
}));

import { useUnsavedChangesGuard } from "../use-unsaved-changes-guard";

function Harness({ enabled }: { enabled: boolean }) {
  const { leaveModal } = useUnsavedChangesGuard(enabled);
  return (
    <div>
      <Link href="/admin/products">Products</Link>
      {leaveModal}
    </div>
  );
}

describe("useUnsavedChangesGuard", () => {
  beforeEach(() => {
    push.mockReset();
  });

  it("does not register beforeunload when no drafts exist", () => {
    render(<Harness enabled={false} />);
    const unload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(false);
  });

  it("registers beforeunload only while drafts exist", () => {
    const { rerender } = render(<Harness enabled />);
    const unload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(true);

    rerender(<Harness enabled={false} />);
    const saved = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(saved);
    expect(saved.defaultPrevented).toBe(false);
  });

  it("asks before an in-app link leaves, and Stay keeps the page", async () => {
    const user = userEvent.setup();
    render(<Harness enabled />);
    await user.click(screen.getByRole("link", { name: "Products" }));
    expect(screen.getByRole("heading", { name: "Unsaved changes" })).toBeInTheDocument();
    expect(
      screen.getByText("They are not on the site yet. They stay in this tab until you save or discard them."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Leave" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Stay" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Stay" }));
    expect(push).not.toHaveBeenCalled();
  });

  it("leaves with router.push", async () => {
    const user = userEvent.setup();
    render(<Harness enabled />);
    fireEvent.click(screen.getByRole("link", { name: "Products" }));
    await user.click(screen.getByRole("button", { name: "Leave" }));
    expect(push).toHaveBeenCalledWith("/admin/products");
  });
});
