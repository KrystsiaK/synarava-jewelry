import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { AdminOrderedList, AdminSelectField } from "@/components/synarava-cms";

type Slot = { id: string; value: string };

function Harness({
  initial = [
    { id: "a", value: "a" },
    { id: "b", value: "b" },
    { id: "c", value: "c" },
  ],
  onChangeSpy,
  minItems = 1,
  maxItems,
  inlineControl = false,
  getError,
}: {
  initial?: Slot[];
  onChangeSpy?: (items: Slot[]) => void;
  minItems?: number;
  maxItems?: number;
  inlineControl?: boolean;
  getError?: (item: Slot) => boolean;
}) {
  const [items, setItems] = useState(initial);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
      }}
    >
      <AdminOrderedList
        label="Slots"
        name="slotIds"
        items={items}
        onChange={(next) => {
          setItems(next);
          onChangeSpy?.(next);
        }}
        getKey={(item, index) => `${item.value}-${index}`}
        getValue={(item) => item.value}
        getSummary={(item) => ({ title: item.value || "(empty)" })}
        minItems={minItems}
        maxItems={maxItems}
        createItem={() => ({ id: `new-${items.length}`, value: "" })}
        addLabel="Add slot"
        inlineControl={inlineControl}
        getError={getError}
        renderItem={(item, { index }) => (
          <label>
            Slot {index + 1}
            <input
              aria-label={`Value ${index + 1}`}
              value={item.value}
              required
              onChange={(event) => {
                const value = event.target.value;
                setItems((current) =>
                  current.map((entry, slot) => (slot === index ? { ...entry, value } : entry)),
                );
              }}
            />
          </label>
        )}
      />
      <button type="submit">Save</button>
    </form>
  );
}

async function openRow(user: ReturnType<typeof userEvent.setup>, title: string) {
  await user.click(screen.getByRole("button", { name: `Open ${title}` }));
}

describe("AdminOrderedList", () => {
  it("reorders with up/down and keeps a minimum of one row", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    expect(screen.getByText("a")).toBeInTheDocument();
    await openRow(user, "a");
    await user.click(screen.getByRole("button", { name: "Move down" }));
    expect(screen.getAllByRole("button", { name: /^Open / }).map((node) => node.getAttribute("aria-label"))).toEqual([
      "Open b",
      "Open a",
      "Open c",
    ]);

    await user.click(screen.getByRole("button", { name: "Remove" }));
    await user.click(screen.getByRole("button", { name: "Open b" }));
    await user.click(screen.getByRole("button", { name: "Remove" }));
    expect(screen.getAllByRole("button", { name: /^Open / })).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Open c" }));
    expect(screen.getByRole("button", { name: "Remove" })).toBeDisabled();
  });

  it("adds a row and writes hidden form values", async () => {
    const user = userEvent.setup();
    const { container } = render(<Harness initial={[{ id: "x", value: "x" }]} />);

    await user.click(screen.getByRole("button", { name: "Add slot" }));
    expect(screen.getAllByRole("button", { name: /^Open / })).toHaveLength(2);

    const hidden = [...container.querySelectorAll('input[name="slotIds"]')].map(
      (node) => (node as HTMLInputElement).value,
    );
    expect(hidden).toEqual(["x", ""]);
  });

  it("trap 1: keeps order local while dragging and calls onChange once on drop", async () => {
    const user = userEvent.setup();
    const onChangeSpy = vi.fn();
    render(<Harness onChangeSpy={onChangeSpy} />);

    const grip = screen.getByRole("button", { name: "Drag a" });
    await user.pointer([{ keys: "[MouseLeft>]", target: grip }]);
    expect(onChangeSpy).not.toHaveBeenCalled();
    expect(grip.closest("[data-row-id]")).toHaveAttribute("data-dragging", "true");

    // jsdom does not measure Motion layout, so drive the same onReorder path a swap uses.
    const group = document.querySelector("[data-reorder-group]");
    const fiberKey = group ? Object.keys(group).find((key) => key.startsWith("__reactFiber$")) : undefined;
    let fiber = group && fiberKey
      ? (group as unknown as Record<string, { memoizedProps?: { onReorder?: (ids: string[]) => void }; return?: unknown }>)[fiberKey]
      : undefined;
    let onReorder: ((ids: string[]) => void) | undefined;
    while (fiber && !onReorder) {
      if (typeof fiber.memoizedProps?.onReorder === "function") onReorder = fiber.memoizedProps.onReorder;
      fiber = fiber.return as typeof fiber;
    }
    const ids = [...document.querySelectorAll("[data-row-id]")].map((row) => row.getAttribute("data-row-id") ?? "");
    expect(onReorder).toBeTypeOf("function");
    act(() => {
      onReorder?.([ids[1]!, ids[2]!, ids[0]!]);
    });
    expect(screen.getAllByRole("button", { name: /^Open / }).map((node) => node.getAttribute("aria-label"))).toEqual([
      "Open b",
      "Open c",
      "Open a",
    ]);
    expect(onChangeSpy).not.toHaveBeenCalled();

    await user.pointer([{ keys: "[/MouseLeft]" }]);
    expect(onChangeSpy).toHaveBeenCalledTimes(1);
    expect(onChangeSpy.mock.calls[0]?.[0].map((item: Slot) => item.value)).toEqual(["b", "c", "a"]);
    expect(screen.getByRole("button", { name: "Drag a" }).closest("[data-row-id]")).not.toHaveAttribute("data-dragging");
  });

  it("trap 1b: parent onChange is not used as the live drag store", async () => {
    const onChangeSpy = vi.fn();
    function Probe() {
      const [items, setItems] = useState<Slot[]>([
        { id: "a", value: "a" },
        { id: "b", value: "b" },
      ]);
      return (
        <AdminOrderedList
          label="Probe"
          items={items}
          onChange={(next) => {
            onChangeSpy(next);
            setItems(next);
          }}
          getKey={(_, index) => String(index)}
          getSummary={(item) => ({ title: item.value })}
          minItems={0}
          renderItem={(item) => <span>{item.value}</span>}
        />
      );
    }
    render(<Probe />);
    const group = document.querySelector("[data-reorder-group]");
    expect(group).not.toBeNull();
    expect(onChangeSpy).not.toHaveBeenCalled();
  });

  it("trap 2: index keys and repeating values keep a stable row id while typing", async () => {
    const user = userEvent.setup();
    render(
      <Harness
        initial={[
          { id: "1", value: "" },
          { id: "2", value: "" },
        ]}
      />,
    );

    await user.click(screen.getAllByRole("button", { name: "Open (empty)" })[0]!);
    const field = screen.getByLabelText("Value 1");
    await user.click(field);
    await user.type(field, "hello");
    expect(field).toHaveFocus();
    expect(field).toHaveValue("hello");
    const row = field.closest("[data-row-id]");
    const rowId = row?.getAttribute("data-row-id");
    expect(rowId).toBeTruthy();
    await user.type(field, "!");
    expect(field.closest("[data-row-id]")).toHaveAttribute("data-row-id", rowId);
    expect(field).toHaveFocus();
  });

  it("trap 4: closed rows keep fields mounted and submit their values", async () => {
    const user = userEvent.setup();
    const submitted: string[] = [];
    function FormHarness() {
      const [items, setItems] = useState<Slot[]>([
        { id: "a", value: "alpha" },
        { id: "b", value: "beta" },
      ]);
      return (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            submitted.push(String(data.get("first") ?? ""), String(data.get("second") ?? ""));
          }}
        >
          <AdminOrderedList
            label="Slots"
            items={items}
            onChange={setItems}
            getKey={(_, index) => String(index)}
            getSummary={(item) => ({ title: item.value })}
            renderItem={(item, { index }) => (
              <input
                name={index === 0 ? "first" : "second"}
                aria-label={`Value ${index + 1}`}
                value={item.value}
                required
                onChange={() => {}}
              />
            )}
          />
          <button type="submit">Save</button>
        </form>
      );
    }
    render(<FormHarness />);
    expect(screen.getByLabelText("Value 1")).toBeInTheDocument();
    expect(screen.getByLabelText("Value 2")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(submitted).toEqual(["alpha", "beta"]);
  });

  it("trap 4b: required in a closed row opens that row instead of blocking silently", async () => {
    const user = userEvent.setup();
    render(
      <Harness
        initial={[
          { id: "a", value: "filled" },
          { id: "b", value: "" },
        ]}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByRole("button", { name: "Open (empty)" })).toHaveAttribute("aria-expanded", "true");
  });

  it("trap 5: exact min=max hides Add and Remove", async () => {
    const user = userEvent.setup();
    render(
      <Harness
        minItems={3}
        maxItems={3}
        initial={[
          { id: "a", value: "a" },
          { id: "b", value: "b" },
          { id: "c", value: "c" },
        ]}
      />,
    );
    expect(screen.queryByRole("button", { name: "Add slot" })).toBeNull();
    await openRow(user, "a");
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
    expect(screen.getByRole("button", { name: "Move down" })).toBeInTheDocument();
  });

  it("trap 6: only the grip starts a drag and allows touch scrolling on the row", () => {
    render(<Harness />);
    const grip = screen.getByRole("button", { name: "Drag a" });
    const row = grip.closest("[data-row-id]") as HTMLElement;
    expect(grip.style.touchAction).toBe("none");
    expect(row.style.touchAction === "none").toBe(false);
  });

  it("trap 7: Move up and Move down keep focus and announce the new position", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await openRow(user, "b");
    const moveUp = screen.getByRole("button", { name: "Move up" });
    moveUp.focus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("button", { name: "Move up" })).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent(/position 1 of 3/i);

    const moveDown = screen.getByRole("button", { name: "Move down" });
    await user.click(moveDown);
    expect(screen.getByRole("button", { name: "Move down" })).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent(/position 2 of 3/i);
  });

  it("trap 7b: reduced motion disables drag layout animation", () => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
    render(<Harness />);
    expect(document.querySelector("[data-component='AdminOrderedList']")).toHaveAttribute(
      "data-reduced-motion",
      "true",
    );
  });

  it("trap 8: list buttons are type=button", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await openRow(user, "a");
    for (const name of ["Drag a", "Open a", "Move up", "Move down", "Remove", "Add slot"]) {
      const button = screen.getByRole("button", { name });
      expect(button).toHaveAttribute("type", "button");
    }
  });

  it("opens a new item at once and focuses its first field", async () => {
    const user = userEvent.setup();
    render(<Harness initial={[{ id: "x", value: "x" }]} />);
    await user.click(screen.getByRole("button", { name: "Add slot" }));
    expect(screen.getByLabelText("Value 2")).toHaveFocus();
  });

  it("opens a row with an error and marks it when closed", async () => {
    const user = userEvent.setup();
    render(
      <Harness
        getError={(item) => item.value === ""}
        initial={[
          { id: "a", value: "ok" },
          { id: "b", value: "" },
        ]}
      />,
    );
    const emptyOpen = screen.getByRole("button", { name: "Open (empty)" });
    expect(emptyOpen).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("ok").closest("[data-row-id]")).not.toHaveAttribute("data-error");
    await user.click(screen.getByRole("button", { name: "Open ok" }));
    expect(emptyOpen.closest("[data-row-id]")).toHaveAttribute("data-error", "true");
    expect(within(emptyOpen.closest("[data-row-id]") as HTMLElement).getByLabelText("Has an error")).toBeInTheDocument();
  });

  it("lets the owner open and close any row after two errors appear", async () => {
    const user = userEvent.setup();
    render(
      <Harness
        getError={() => true}
        initial={[
          { id: "a", value: "a" },
          { id: "b", value: "b" },
        ]}
      />,
    );
    const row1 = screen.getByRole("button", { name: "Open a" });
    const row2 = screen.getByRole("button", { name: "Open b" });
    await user.click(row2);
    expect(row2).toHaveAttribute("aria-expanded", "true");
    expect(row1).toHaveAttribute("aria-expanded", "false");
    await user.click(row2);
    expect(row1).toHaveAttribute("aria-expanded", "false");
    expect(row2).toHaveAttribute("aria-expanded", "false");
    expect(row1.closest("[data-row-id]")).toHaveAttribute("data-error", "true");
    expect(row2.closest("[data-row-id]")).toHaveAttribute("data-error", "true");
    expect(within(row1.closest("[data-row-id]") as HTMLElement).getByLabelText("Has an error")).toBeInTheDocument();
    expect(within(row2.closest("[data-row-id]") as HTMLElement).getByLabelText("Has an error")).toBeInTheDocument();
  });

  it("hydrates the first render without a console error", async () => {
    const list = (
      <AdminOrderedList
        label="Slots"
        items={[
          { id: "a", value: "a" },
          { id: "b", value: "b" },
        ]}
        onChange={() => {}}
        getKey={(item) => item.id}
        getSummary={(item) => ({ title: item.value })}
        renderItem={(item) => <span>{item.value}</span>}
      />
    );
    const html = renderToString(list);
    const host = document.body.appendChild(document.createElement("div"));
    host.innerHTML = html;
    const errors: unknown[][] = [];
    const spy = vi.spyOn(console, "error").mockImplementation((...args) => {
      errors.push(args);
    });
    const onRecoverableError = vi.fn();
    let root: ReturnType<typeof hydrateRoot> | undefined;
    try {
      root = await act(async () => hydrateRoot(host, list, { onRecoverableError }));
      expect(onRecoverableError).not.toHaveBeenCalled();
      expect(errors).toEqual([]);
    } finally {
      spy.mockRestore();
      act(() => root?.unmount());
      host.remove();
    }
  });

  it("restores controlled field values after the parent form resets", async () => {
    function SelectHarness() {
      const [items, setItems] = useState(["tortoise", "half-moon"]);
      return (
        <form>
          <AdminOrderedList
            label="Products"
            items={items}
            onChange={setItems}
            getKey={(_, index) => String(index)}
            getSummary={(id) => ({ title: id || "Choose" })}
            minItems={2}
            maxItems={2}
            renderItem={(id, { index }) => (
              <AdminSelectField
                label={`Product ${index + 1}`}
                name={`editProductId${index + 1}`}
                value={id}
                onChange={(event) => {
                  const value = event.target.value;
                  setItems((current) => current.map((entry, slot) => (slot === index ? value : entry)));
                }}
              >
                <option value="">Choose</option>
                <option value="tortoise" disabled={id !== "tortoise" && items.includes("tortoise")}>
                  Tortoise
                </option>
                <option value="half-moon" disabled={id !== "half-moon" && items.includes("half-moon")}>
                  Moon
                </option>
              </AdminSelectField>
            )}
          />
        </form>
      );
    }
    const view = render(<SelectHarness />);
    expect(screen.getByLabelText("Product 1")).toHaveValue("tortoise");
    view.container.querySelector("form")?.reset();
    await waitFor(() => {
      expect(screen.getByLabelText("Product 1")).toHaveValue("tortoise");
      expect(screen.getByLabelText("Product 2")).toHaveValue("half-moon");
    });
  });

  it("keeps one row open at a time", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await openRow(user, "a");
    expect(screen.getByRole("button", { name: "Open a" })).toHaveAttribute("aria-expanded", "true");
    await openRow(user, "b");
    expect(screen.getByRole("button", { name: "Open a" })).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("button", { name: "Open b" })).toHaveAttribute("aria-expanded", "true");
  });
});
