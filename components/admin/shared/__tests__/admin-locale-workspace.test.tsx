import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { AdminLocaleTabs, AdminLocaleWorkspace } from "@/components/admin/shared/admin-locale-workspace";

function setup(props: Partial<React.ComponentProps<typeof AdminLocaleWorkspace>> = {}) {
  return render(
    <AdminLocaleWorkspace
      storageKey="test"
      en={<input aria-label="Title (EN)" defaultValue="Ring" />}
      pt={<input aria-label="Title (PT)" defaultValue="Anel" />}
      {...props}
    />,
  );
}

beforeEach(() => {
  sessionStorage.clear();
});

describe("AdminLocaleWorkspace", () => {
  it("shows the EN panel by default and hides PT", () => {
    setup();
    expect(screen.getByLabelText("Title (EN)")).toBeVisible();
    expect(screen.getByLabelText("Title (PT)").closest('[role="tabpanel"]')).toHaveAttribute("hidden");
  });

  it("switches panels on tab click without unmounting the hidden one", async () => {
    const user = userEvent.setup();
    setup();
    const ptInput = screen.getByLabelText<HTMLInputElement>("Title (PT)");
    await user.clear(ptInput);
    await user.type(ptInput, "Anel Novo");

    await user.click(screen.getByRole("tab", { name: "English" }));
    expect(screen.getByLabelText("Title (EN)").closest('[role="tabpanel"]')).not.toHaveAttribute("hidden");

    await user.click(screen.getByRole("tab", { name: "Português" }));
    expect(screen.getByLabelText<HTMLInputElement>("Title (PT)").value).toBe("Anel Novo");
  });

  it("supports ArrowRight/ArrowLeft/Home/End keyboard navigation between tabs", async () => {
    const user = userEvent.setup();
    setup();
    const enTab = screen.getByRole("tab", { name: "English" });
    const ptTab = screen.getByRole("tab", { name: "Português" });

    enTab.focus();
    await user.keyboard("{ArrowRight}");
    expect(ptTab).toHaveFocus();
    expect(ptTab).toHaveAttribute("aria-selected", "true");

    await user.keyboard("{ArrowLeft}");
    expect(enTab).toHaveFocus();
    expect(enTab).toHaveAttribute("aria-selected", "true");

    await user.keyboard("{End}");
    expect(ptTab).toHaveFocus();

    await user.keyboard("{Home}");
    expect(enTab).toHaveFocus();
  });

  it("switches locally without submitting the surrounding form", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
    render(<form onSubmit={onSubmit}><AdminLocaleWorkspace storageKey="network-free" en={<input />} pt={<input />} /></form>);
    await user.click(screen.getByRole("tab", { name: "Português" }));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("remembers the active locale in sessionStorage per storageKey", async () => {
    const user = userEvent.setup();
    const { unmount } = setup({ storageKey: "product:abc" });
    await user.click(screen.getByRole("tab", { name: "Português" }));
    unmount();

    setup({ storageKey: "product:abc" });
    expect(screen.getByLabelText("Title (PT)").closest('[role="tabpanel"]')).not.toHaveAttribute("hidden");
  });

  it("does not leak the remembered locale across a different storageKey", async () => {
    const user = userEvent.setup();
    const { unmount } = setup({ storageKey: "product:abc" });
    await user.click(screen.getByRole("tab", { name: "Português" }));
    unmount();

    setup({ storageKey: "collection:xyz" });
    expect(screen.getByLabelText("Title (EN)").closest('[role="tabpanel"]')).not.toHaveAttribute("hidden");
  });

  it("shows a Shopify sync status badge for PT when provided", () => {
    setup({ ptStatus: "CONFLICT" });
    expect(screen.getByText(/SHOPIFY: CONFLICT/)).toBeInTheDocument();
  });

  it("forces open the locale of the first validation error", () => {
    setup({ forceLocale: "PT" });
    expect(screen.getByLabelText("Title (PT)").closest('[role="tabpanel"]')).not.toHaveAttribute("hidden");
  });
});

describe("AdminLocaleTabs with a custom locale list", () => {
  it("renders a tab per entry, not just EN/PT, and keeps keyboard nav in range", async () => {
    const user = userEvent.setup();
    const locales = [
      { code: "en", label: "English" },
      { code: "pt", label: "Português" },
      { code: "ru", label: "Русский" },
    ];
    const onSelect = vi.fn();
    render(<AdminLocaleTabs active="en" onSelect={onSelect} locales={locales} />);

    expect(screen.getAllByRole("tab")).toHaveLength(3);
    expect(screen.getByRole("tab", { name: "Русский" })).toBeInTheDocument();

    const enTab = screen.getByRole("tab", { name: "English" });
    enTab.focus();
    await user.keyboard("{End}");
    expect(onSelect).toHaveBeenLastCalledWith("ru");
  });

  it("treats locales[0] as the source tab order, not a hardcoded EN-first list", () => {
    const locales = [
      { code: "pt", label: "Português" },
      { code: "en", label: "English" },
    ];
    render(<AdminLocaleTabs active="pt" onSelect={() => {}} locales={locales} />);
    const tabs = screen.getAllByRole("tab");
    expect(tabs[0]).toHaveAccessibleName("Português");
    expect(tabs[0]).toHaveAttribute("aria-selected", "true");
    expect(tabs[1]).toHaveAccessibleName("English");
  });

  it("marks every conflictLocales entry with data-conflict", () => {
    const locales = [
      { code: "en", label: "English" },
      { code: "pt", label: "Português" },
      { code: "ru", label: "Русский" },
    ];
    render(
      <AdminLocaleTabs
        active="en"
        onSelect={() => {}}
        locales={locales}
        conflictLocales={new Set(["en", "pt", "ru"])}
      />,
    );
    for (const tab of screen.getAllByRole("tab")) {
      expect(tab).toHaveAttribute("data-conflict", "true");
    }
  });

  it("uses conflictHint on presence conflict pips", () => {
    const locales = [
      { code: "en", label: "English" },
      { code: "pt", label: "Português" },
    ];
    render(
      <AdminLocaleTabs
        active="en"
        onSelect={() => {}}
        locales={locales}
        conflictLocales={new Set(["en", "pt"])}
        conflictHint="Not in Shopify yet"
      />,
    );
    const pips = document.querySelectorAll('.adm-locale-tab__pip[data-tone="conflict"]');
    expect(pips).toHaveLength(2);
    for (const pip of pips) {
      expect(pip).toHaveAttribute("title", "Not in Shopify yet");
      expect(pip).toHaveAttribute("aria-label", "Not in Shopify yet");
    }
  });
});

describe("AdminLocaleTabs language frame", () => {
  const locales = [
    { code: "en", label: "English" },
    { code: "pt", label: "Português" },
    { code: "ru", label: "Русский" },
  ];

  function FrameHarness({ shell }: { shell: "panel" | "form" }) {
    const [active, setActive] = useState("en");
    const tabs = (
      <AdminLocaleTabs active={active} onSelect={setActive} locales={locales} />
    );
    if (shell === "form") {
      return <form data-testid="shell">{tabs}</form>;
    }
    return (
      <div className="adm-panel" data-testid="outer">
        <div className="adm-panel" data-testid="shell">{tabs}</div>
      </div>
    );
  }

  it("paints the nearest panel, and follows the selected language", async () => {
    const user = userEvent.setup();
    render(<FrameHarness shell="panel" />);
    const shell = screen.getByTestId("shell");
    const outer = screen.getByTestId("outer");

    expect(shell).toHaveClass("adm-locale-frame");
    expect(shell).toHaveAttribute("data-locale", "en");
    expect(outer).not.toHaveClass("adm-locale-frame");

    await user.click(screen.getByRole("tab", { name: "Português" }));
    expect(shell).toHaveAttribute("data-locale", "pt");
    expect(outer).not.toHaveAttribute("data-locale");
  });

  it("paints the enclosing form when the tabs are not inside a panel", async () => {
    const user = userEvent.setup();
    render(<FrameHarness shell="form" />);
    const shell = screen.getByTestId("shell");

    expect(shell).toHaveClass("adm-locale-frame");
    expect(shell).toHaveAttribute("data-locale", "en");

    await user.click(screen.getByRole("tab", { name: "Русский" }));
    expect(shell).toHaveAttribute("data-locale", "ru");
  });
});

describe("AdminLocaleTabs empty and unsaved marks", () => {
  const locales = [
    { code: "en", label: "English" },
    { code: "pt", label: "Português" },
    { code: "es", label: "Español" },
  ];

  it("mutes empty locales until selected and names them Not translated yet", () => {
    render(
      <AdminLocaleTabs
        active="en"
        onSelect={() => {}}
        locales={locales}
        emptyLocales={["es"]}
      />,
    );
    const empty = screen.getByRole("tab", { name: "Español, Not translated yet" });
    expect(empty).toHaveAttribute("data-empty", "true");
    expect(screen.getByRole("tab", { name: "English" })).not.toHaveAttribute("data-empty");
  });

  it("marks unsaved locales with a pencil and says so in the tab name", () => {
    render(
      <AdminLocaleTabs
        active="en"
        onSelect={() => {}}
        locales={locales}
        dirtyLocales={["pt"]}
      />,
    );
    const dirty = screen.getByRole("tab", { name: "Português, Unsaved changes" });
    expect(dirty).toHaveAttribute("data-dirty", "true");
    expect(dirty.querySelector(".adm-locale-tab__pencil")).toBeInTheDocument();
  });

  it("paints the locale gradient on the frame", () => {
    render(
      <div className="adm-panel" data-testid="shell">
        <AdminLocaleTabs active="pt" onSelect={() => {}} locales={locales} />
      </div>,
    );
    expect(screen.getByTestId("shell").style.getPropertyValue("--locale-tone-gradient")).toBe(
      "var(--adm-locale-pt-gradient)",
    );
  });
});

describe("AdminLocaleTabs trailing", () => {
  it("renders the trailing slot when provided", () => {
    const { rerender } = render(<AdminLocaleTabs active="EN" onSelect={() => {}} />);
    expect(screen.queryByRole("button", { name: "Open conflicts" })).not.toBeInTheDocument();

    rerender(
      <AdminLocaleTabs
        active="EN"
        onSelect={() => {}}
        trailing={<button type="button">Open conflicts</button>}
      />,
    );
    expect(screen.getByRole("button", { name: "Open conflicts" })).toBeInTheDocument();
  });
});
