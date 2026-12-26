import { z } from "zod";

export type DraftField = { base: string; value: string };
export type DraftItem = Record<string, DraftField>;
export type DraftSnapshot = Record<string, DraftItem>;

const fieldSchema = z.object({ base: z.string(), value: z.string() });
const storedSchema = z.record(z.string(), z.record(z.string(), fieldSchema));

const EMPTY: DraftSnapshot = {};

/** Line endings match; surrounding space is kept. */
export function sameText(left: string, right: string): boolean {
  return normalizeNewlines(left) === normalizeNewlines(right);
}

function normalizeNewlines(value: string): string {
  return value.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

function canUseStorage(): boolean {
  return typeof window !== "undefined";
}

export function createDraftStore(storageKey: string) {
  let state: DraftSnapshot = EMPTY;
  let snapshot: DraftSnapshot = EMPTY;
  let hydrated = false;
  const listeners = new Set<() => void>();

  function emit() {
    snapshot = state;
    for (const listener of listeners) listener();
  }

  function persist() {
    if (!canUseStorage()) return;
    try {
      if (Object.keys(state).length === 0) {
        sessionStorage.removeItem(storageKey);
        return;
      }
      sessionStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      // Memory stays the source of truth when storage is missing or full.
    }
  }

  function replace(next: DraftSnapshot) {
    state = next;
    persist();
    emit();
  }

  function hydrate() {
    if (hydrated || !canUseStorage()) return;
    hydrated = true;
    try {
      const raw = sessionStorage.getItem(storageKey);
      if (!raw) return;
      const parsed = storedSchema.safeParse(JSON.parse(raw));
      if (!parsed.success) {
        sessionStorage.removeItem(storageKey);
        return;
      }
      state = parsed.data;
      emit();
    } catch {
      try {
        sessionStorage.removeItem(storageKey);
      } catch {
        // Ignore storage failures on read.
      }
    }
  }

  function itemOf(itemId: string): DraftItem {
    return state[itemId] ?? {};
  }

  return {
    subscribe(listener: () => void) {
      hydrate();
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot() {
      return snapshot;
    },
    getServerSnapshot() {
      return EMPTY;
    },
    set(itemId: string, field: string, value: string, base: string) {
      const current = itemOf(itemId);
      const fieldBase = current[field]?.base ?? base;
      const nextItem = { ...current };
      if (sameText(value, fieldBase)) delete nextItem[field];
      else nextItem[field] = { base: fieldBase, value };
      const next = { ...state };
      if (Object.keys(nextItem).length === 0) delete next[itemId];
      else next[itemId] = nextItem;
      replace(next);
    },
    reset(itemId?: string) {
      if (!itemId) {
        replace(EMPTY);
        return;
      }
      if (!(itemId in state)) return;
      const next = { ...state };
      delete next[itemId];
      replace(next);
    },
    markSaved(itemId: string, sent: Record<string, string>) {
      const current = itemOf(itemId);
      if (Object.keys(current).length === 0) return;
      const nextItem = { ...current };
      for (const [field, sentValue] of Object.entries(sent)) {
        const draft = nextItem[field];
        if (!draft) continue;
        if (sameText(draft.value, sentValue)) delete nextItem[field];
        else nextItem[field] = { base: sentValue, value: draft.value };
      }
      const next = { ...state };
      if (Object.keys(nextItem).length === 0) delete next[itemId];
      else next[itemId] = nextItem;
      replace(next);
    },
    resetForTests() {
      hydrated = false;
      state = EMPTY;
      snapshot = EMPTY;
      if (canUseStorage()) {
        try {
          sessionStorage.removeItem(storageKey);
        } catch {
          // Tests still reset memory.
        }
      }
      emit();
    },
  };
}
