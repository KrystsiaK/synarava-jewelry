import { z } from "zod";

export type DraftField = { base: string; value: string };
export type DraftSnapshot = Record<string, DraftField>;

const fieldSchema = z.object({ base: z.string(), value: z.string() });
const storedSchema = z.record(z.string(), fieldSchema);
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
    hydrate,
    set(itemId: string, field: DraftField) {
      const next = { ...state };
      if (sameText(field.value, field.base)) delete next[itemId];
      else next[itemId] = { base: field.base, value: field.value };
      replace(next);
    },
    reset(itemId?: string) {
      if (itemId === undefined) {
        replace(EMPTY);
        return;
      }
      if (!(itemId in state)) return;
      const next = { ...state };
      delete next[itemId];
      replace(next);
    },
    markSaved(itemId: string, sent: string) {
      const current = state[itemId];
      if (!current) return;
      if (sameText(current.value, sent)) {
        this.reset(itemId);
        return;
      }
      this.set(itemId, { base: sent, value: current.value });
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
