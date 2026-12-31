type FormFingerprint = Record<string, string>;

function valueToken(value: FormDataEntryValue) {
  return value instanceof File ? `file:${value.name}:${value.size}` : String(value);
}

/** Stable FormData snapshot. Files compare by name and size. */
export function snapshotPageForm(form: HTMLFormElement): FormFingerprint {
  const grouped = new Map<string, string[]>();
  for (const [key, value] of new FormData(form).entries()) {
    grouped.set(key, [...(grouped.get(key) ?? []), valueToken(value)]);
  }
  return Object.fromEntries(
    [...grouped.entries()].map(([key, values]) => [key, values.join("\u0001")]),
  );
}

function localeForKey(key: string, translationLocales: readonly string[]) {
  for (const locale of translationLocales) {
    if (key.startsWith(locale) && key.length > locale.length && key[locale.length] === key[locale.length]?.toUpperCase()) {
      return locale;
    }
  }
  return "en";
}

export function dirtyPageLocales(
  current: FormFingerprint,
  baseline: FormFingerprint,
  translationLocales: readonly string[],
) {
  const dirty = new Set<string>();
  const keys = new Set([...Object.keys(current), ...Object.keys(baseline)]);
  for (const key of keys) {
    if ((current[key] ?? "") === (baseline[key] ?? "")) continue;
    dirty.add(localeForKey(key, translationLocales));
  }
  return dirty;
}
