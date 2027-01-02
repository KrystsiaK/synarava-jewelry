"use client";

import { DotsSixVertical } from "@phosphor-icons/react";
import { Reorder, useDragControls, useReducedMotion } from "motion/react";
import {
  Fragment,
  useEffect,
  useId,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";

import {
  appendOrderedItem,
  moveOrderedItemDown,
  moveOrderedItemUp,
  removeOrderedItem,
} from "@/lib/admin/ordered-ids";
import { AdminButton } from "@/components/admin/shared/admin-button";
import { AdminHelp } from "@/components/admin/shared/admin-help";
import { cn } from "@/lib/ui";

export type AdminOrderedListSummary = {
  title: ReactNode;
  detail?: ReactNode;
  thumbnail?: ReactNode;
};

export type AdminOrderedListProps<T> = {
  /** Accessible list label. */
  label: ReactNode;
  help?: ReactNode;
  items: T[];
  onChange: (items: T[]) => void;
  getKey: (item: T, index: number) => string;
  getSummary: (item: T, index: number) => AdminOrderedListSummary;
  /** Value written to each hidden input when `name` is set. */
  getValue?: (item: T, index: number) => string;
  /** Repeated form field name (`FormData.getAll(name)`). */
  name?: string;
  minItems?: number;
  maxItems?: number;
  renderItem: (item: T, meta: { index: number }) => ReactNode;
  /** Factory for a new empty row when Add is pressed. */
  createItem?: () => T;
  addLabel?: string;
  /** One control stays in the closed line (email, collection pick, product pick). */
  inlineControl?: boolean;
  getError?: (item: T, index: number) => boolean;
  /** Caller-owned remove (e.g. confirmation). When omitted the list removes the row. */
  onRemoveItem?: (item: T, index: number) => void;
  className?: string;
};

type Slot<T> = { id: string; item: T };

function createRowId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `row-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** First-render ids must match on the server and in the browser. */
function firstRenderRowId(prefix: string, index: number): string {
  return `${prefix}-${index}`;
}

function summaryLabel(title: ReactNode): string {
  return typeof title === "string" || typeof title === "number" ? String(title) : "row";
}

function firstFocusable(root: HTMLElement | null): HTMLElement | null {
  if (!root) return null;
  return root.querySelector<HTMLElement>(
    "input:not([type='hidden']):not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex='-1'])",
  );
}


function OrderedRow<T>({
  slot,
  index,
  total,
  open,
  dragging,
  inlineControl,
  canMoveUp,
  canMoveDown,
  canRemove,
  showRemove,
  reducedMotion,
  formEpoch,
  name,
  getValue,
  getSummary,
  getError,
  renderItem,
  onToggle,
  onMoveUp,
  onMoveDown,
  onRemove,
  onDragBegin,
  onDragFinish,
}: {
  slot: Slot<T>;
  index: number;
  total: number;
  open: boolean;
  dragging: boolean;
  inlineControl: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  canRemove: boolean;
  showRemove: boolean;
  reducedMotion: boolean;
  formEpoch: number;
  name?: string;
  getValue?: (item: T, index: number) => string;
  getSummary: (item: T, index: number) => AdminOrderedListSummary;
  getError?: (item: T, index: number) => boolean;
  renderItem: (item: T, meta: { index: number }) => ReactNode;
  onToggle: () => void;
  onMoveUp: (button: HTMLButtonElement) => void;
  onMoveDown: (button: HTMLButtonElement) => void;
  onRemove: () => void;
  onDragBegin: () => void;
  onDragFinish: () => void;
}) {
  const controls = useDragControls();
  const summary = getSummary(slot.item, index);
  const titleText = summaryLabel(summary.title);
  const hasError = Boolean(getError?.(slot.item, index));
  const value = getValue?.(slot.item, index) ?? "";

  function startDrag(event: ReactPointerEvent<HTMLButtonElement>) {
    event.preventDefault();
    onDragBegin();
    controls.start(event);
  }

  return (
    <Reorder.Item
      as="li"
      value={slot.id}
      id={slot.id}
      dragListener={false}
      dragControls={controls}
      dragElastic={reducedMotion ? 0 : 0.12}
      layout={reducedMotion ? undefined : true}
      className="adm-ordered-list__row"
      data-row-id={slot.id}
      data-open={open ? "true" : "false"}
      data-error={hasError ? "true" : undefined}
      data-dragging={dragging ? "true" : undefined}
      data-inline={inlineControl ? "true" : undefined}
      onDragStart={onDragBegin}
      onDragEnd={onDragFinish}
      style={{ position: "relative" }}
      transition={reducedMotion ? { duration: 0 } : undefined}
    >
      <div className="adm-ordered-list__card">
        {name ? <input type="hidden" name={name} value={value} readOnly /> : null}
        <div className="adm-ordered-list__line">
          <button
            type="button"
            className="adm-ordered-list__grip"
            aria-label={`Drag ${titleText}`}
            style={{ touchAction: "none" }}
            onPointerDown={startDrag}
          >
            <DotsSixVertical size={18} weight="bold" aria-hidden="true" />
          </button>
          {inlineControl ? (
            <div className="adm-ordered-list__inline">
              <Fragment key={formEpoch}>{renderItem(slot.item, { index })}</Fragment>
            </div>
          ) : (
            <button
              type="button"
              className="adm-ordered-list__summary"
              aria-expanded={open}
              aria-label={`Open ${titleText}`}
              onClick={onToggle}
            >
              {summary.thumbnail ? (
                <span className="adm-ordered-list__thumb">{summary.thumbnail}</span>
              ) : null}
              <span className="adm-ordered-list__copy">
                <span className="adm-ordered-list__title">{summary.title}</span>
                {summary.detail ? (
                  <span className="adm-ordered-list__detail">{summary.detail}</span>
                ) : null}
              </span>
              {hasError ? (
                <span className="adm-ordered-list__error-mark" aria-label="Has an error">
                  !
                </span>
              ) : null}
              <span className="adm-ordered-list__caret" aria-hidden="true">
                {open ? "▴" : "▾"}
              </span>
            </button>
          )}
          {inlineControl ? (
            <button
              type="button"
              className="adm-ordered-list__caret-btn"
              aria-expanded={open}
              aria-label={`Open ${titleText}`}
              onClick={onToggle}
            >
              {hasError ? (
                <span className="adm-ordered-list__error-mark" aria-label="Has an error">
                  !
                </span>
              ) : null}
              <span aria-hidden="true">{open ? "▴" : "▾"}</span>
            </button>
          ) : null}
        </div>
        <div
          className="adm-ordered-list__fields"
          data-open={open ? "true" : "false"}
        >
          <div className="adm-ordered-list__fields-inner">
            {inlineControl ? null : <Fragment key={formEpoch}>{renderItem(slot.item, { index })}</Fragment>}
            {open ? (
              <div className="adm-ordered-list__actions">
                <AdminButton
                  type="button"
                  variant="secondary"
                  disabled={!canMoveUp}
                  onClick={(event) => onMoveUp(event.currentTarget)}
                >
                  Move up
                </AdminButton>
                <AdminButton
                  type="button"
                  variant="secondary"
                  disabled={!canMoveDown}
                  onClick={(event) => onMoveDown(event.currentTarget)}
                >
                  Move down
                </AdminButton>
                {showRemove ? (
                  <>
                    <span className="adm-ordered-list__push" aria-hidden="true" />
                    <AdminButton
                      type="button"
                      variant="danger"
                      disabled={!canRemove}
                      onClick={onRemove}
                    >
                      Remove
                    </AdminButton>
                  </>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
        <span className="sr-only">
          Position {index + 1} of {total}
        </span>
      </div>
    </Reorder.Item>
  );
}

/**
 * Compact ordered list: one line per item, drag from the grip, fields open on press.
 */
export function AdminOrderedList<T>({
  label,
  help,
  items,
  onChange,
  getSummary,
  getValue,
  name,
  minItems = 1,
  maxItems,
  renderItem,
  createItem,
  addLabel = "Add item",
  inlineControl = false,
  getError,
  onRemoveItem,
  className,
}: AdminOrderedListProps<T>) {
  const motionReduced = Boolean(useReducedMotion());
  const reducedMotion =
    motionReduced
    || (typeof window !== "undefined"
      && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const liveId = useId();
  const rowIdPrefix = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const slotsRef = useRef<Slot<T>[]>([]);
  const pendingFocusId = useRef<string | null>(null);
  const [slots, setSlots] = useState<Slot<T>[]>(() =>
    items.map((item, index) => ({ id: firstRenderRowId(rowIdPrefix, index), item })),
  );
  const [openId, setOpenId] = useState<string | null>(() => {
    const index = items.findIndex((item, itemIndex) => getError?.(item, itemIndex));
    return index >= 0 ? firstRenderRowId(rowIdPrefix, index) : null;
  });
  const [openedErrorKey, setOpenedErrorKey] = useState(() =>
    items.flatMap((item, index) =>
      getError?.(item, index) ? [firstRenderRowId(rowIdPrefix, index)] : [],
    ).join("\0"),
  );
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [formEpoch, setFormEpoch] = useState(0);

  const canAdd = Boolean(createItem) && (maxItems == null || items.length < maxItems);
  const showRemove = !(minItems != null && maxItems != null && minItems === maxItems);
  const displaySlots =
    slots.length === items.length
      ? slots
      : items.map((item, index) => ({
          id: slots[index]?.id ?? `pending-${index}`,
          item,
        }));
  const errorIds = displaySlots.flatMap((slot, index) =>
    getError?.(slot.item, index) ? [slot.id] : [],
  );
  const errorKey = errorIds.join("\0");
  if (errorKey !== openedErrorKey) {
    const previous = new Set(openedErrorKey.split("\0").filter(Boolean));
    const appeared = errorIds.find((id) => !previous.has(id));
    setOpenedErrorKey(errorKey);
    if (appeared) setOpenId(appeared);
  }

  useEffect(() => {
    slotsRef.current = displaySlots;
  }, [displaySlots]);

  useEffect(() => {
    if (draggingRef.current) return;
    setSlots((current) => {
      if (current.length === items.length) {
        return current.map((slot, index) => ({ ...slot, item: items[index]! }));
      }
      if (items.length > current.length) {
        const kept = current.map((slot, index) => ({ ...slot, item: items[index]! }));
        const added = items.slice(current.length).map((item) => ({ id: createRowId(), item }));
        return [...kept, ...added];
      }
      return items.map((item, index) => ({
        id: current[index]?.id ?? createRowId(),
        item,
      }));
    });
  }, [items]);

  useEffect(() => {
    const id = pendingFocusId.current;
    if (!id) return;
    const row = rootRef.current?.querySelector<HTMLElement>(`[data-row-id="${id}"]`);
    const fields = row?.querySelector<HTMLElement>(".adm-ordered-list__fields") ?? null;
    const field = firstFocusable(fields ?? row ?? null);
    field?.focus();
    pendingFocusId.current = null;
  }, [formEpoch, openId, slots]);

  useEffect(() => {
    const root = rootRef.current;
    const form = root?.closest("form");
    if (!form || !root) return;
    const listRoot = root;

    function revealInvalid(target: EventTarget | null) {
      if (!(target instanceof HTMLElement) || !listRoot.contains(target)) return;
      const row = target.closest<HTMLElement>("[data-row-id]");
      const id = row?.getAttribute("data-row-id");
      if (id) setOpenId(id);
    }

    function onInvalid(event: Event) {
      revealInvalid(event.target);
    }

    function onSubmit() {
      const invalid = listRoot.querySelector<HTMLElement>(":invalid");
      if (invalid) revealInvalid(invalid);
    }

    function onReset() {
      // Remount fields so controlled values paint again after the browser reset.
      queueMicrotask(() => setFormEpoch((epoch) => epoch + 1));
    }

    form.addEventListener("invalid", onInvalid, true);
    form.addEventListener("submit", onSubmit, true);
    form.addEventListener("reset", onReset);
    return () => {
      form.removeEventListener("invalid", onInvalid, true);
      form.removeEventListener("submit", onSubmit, true);
      form.removeEventListener("reset", onReset);
    };
  }, []);

  function commit(nextSlots: Slot<T>[], movedId?: string) {
    slotsRef.current = nextSlots;
    setSlots(nextSlots);
    onChange(nextSlots.map((slot) => slot.item));
    if (movedId) {
      const position = nextSlots.findIndex((slot) => slot.id === movedId) + 1;
      setAnnouncement(`Moved to position ${position} of ${nextSlots.length}`);
    }
  }

  function restoreFocus(button: HTMLButtonElement, labelText: string, rowId: string) {
    requestAnimationFrame(() => {
      const row = rootRef.current?.querySelector<HTMLElement>(`[data-row-id="${rowId}"]`);
      const next =
        row?.querySelector<HTMLButtonElement>(`button:not([disabled])`) &&
        [...(row?.querySelectorAll("button") ?? [])].find(
          (node) => node.textContent === labelText,
        );
      (next ?? button).focus();
    });
  }

  function move(index: number, direction: "up" | "down", button: HTMLButtonElement) {
    const nextItems =
      direction === "up" ? moveOrderedItemUp(items, index) : moveOrderedItemDown(items, index);
    const nextSlots =
      direction === "up"
        ? moveOrderedItemUp(displaySlots, index)
        : moveOrderedItemDown(displaySlots, index);
    const movedId = displaySlots[index]?.id;
    commit(
      nextSlots.map((slot, slotIndex) => ({ ...slot, item: nextItems[slotIndex]! })),
      movedId,
    );
    if (movedId) restoreFocus(button, direction === "up" ? "Move up" : "Move down", movedId);
  }

  function remove(index: number) {
    const slot = displaySlots[index];
    if (!slot) return;
    if (onRemoveItem) {
      onRemoveItem(slot.item, index);
      return;
    }
    const nextItems = removeOrderedItem(items, index, minItems);
    if (nextItems.length === items.length) return;
    const nextSlots = displaySlots.filter((_, slotIndex) => slotIndex !== index);
    if (openId === slot.id) setOpenId(null);
    commit(nextSlots);
  }

  function add() {
    if (!createItem || !canAdd) return;
    const item = createItem();
    const nextItems = appendOrderedItem(items, item, maxItems);
    if (nextItems.length === items.length) return;
    const id = createRowId();
    pendingFocusId.current = id;
    setOpenId(id);
    commit([...displaySlots, { id, item }]);
  }

  function reorderLocal(nextIds: string[]) {
    const byId = new Map(displaySlots.map((slot) => [slot.id, slot]));
    const nextSlots = nextIds.flatMap((id) => {
      const slot = byId.get(id);
      return slot ? [slot] : [];
    });
    slotsRef.current = nextSlots;
    setSlots(nextSlots);
    if (!draggingRef.current) {
      const nextItems = nextSlots.map((slot) => slot.item);
      const changed = nextItems.some((item, index) => item !== items[index]);
      if (changed) onChange(nextItems);
    }
  }

  function finishDrag() {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setDraggingId(null);
    const nextItems = slotsRef.current.map((slot) => slot.item);
    const changed = nextItems.some((item, index) => item !== items[index]);
    if (changed) onChange(nextItems);
  }

  useEffect(() => {
    function endPointerDrag() {
      finishDrag();
    }
    window.addEventListener("pointerup", endPointerDrag);
    window.addEventListener("pointercancel", endPointerDrag);
    return () => {
      window.removeEventListener("pointerup", endPointerDrag);
      window.removeEventListener("pointercancel", endPointerDrag);
    };
  });

  return (
    <div
      ref={rootRef}
      data-component="AdminOrderedList"
      data-reduced-motion={reducedMotion ? "true" : "false"}
      className={cn("adm-ordered-list", className)}
    >
      <div className="adm-ordered-list__header">
        <span className="adm-label-row">
          <span className="adm-label">{label}</span>
          {help ? <AdminHelp>{help}</AdminHelp> : null}
        </span>
      </div>

      <Reorder.Group
        as="ul"
        axis="y"
        values={displaySlots.map((slot) => slot.id)}
        onReorder={reorderLocal}
        className="adm-ordered-list__rows"
        aria-label={typeof label === "string" ? label : undefined}
        data-reorder-group=""
      >
        {displaySlots.map((slot, index) => (
          <OrderedRow
            key={slot.id}
            slot={slot}
            index={index}
            total={displaySlots.length}
            open={openId === slot.id}
            dragging={draggingId === slot.id}
            inlineControl={inlineControl}
            canMoveUp={index > 0}
            canMoveDown={index < displaySlots.length - 1}
            canRemove={items.length > minItems}
            showRemove={showRemove}
            reducedMotion={reducedMotion}
            formEpoch={formEpoch}
            name={name}
            getValue={getValue}
            getSummary={getSummary}
            getError={getError}
            renderItem={renderItem}
            onToggle={() => setOpenId((current) => (current === slot.id ? null : slot.id))}
            onMoveUp={(button) => move(index, "up", button)}
            onMoveDown={(button) => move(index, "down", button)}
            onRemove={() => remove(index)}
            onDragBegin={() => {
              draggingRef.current = true;
              setDraggingId(slot.id);
            }}
            onDragFinish={finishDrag}
          />
        ))}
      </Reorder.Group>

      {canAdd ? (
        <button type="button" className="adm-ordered-list__add" aria-label={addLabel} onClick={add}>
          <span aria-hidden="true">+</span> {addLabel}
        </button>
      ) : null}

      <div id={liveId} className="sr-only" role="status" aria-live="polite">
        {announcement}
      </div>
    </div>
  );
}
