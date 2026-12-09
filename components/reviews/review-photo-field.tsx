"use client";

import { Check } from "@phosphor-icons/react/ssr";
import { useId, useState } from "react";

import { REVIEW_PHOTO_LIMITS } from "@/lib/reviews/photo-config";
import {
  mergeReviewPhotoSelection,
  removeReviewPhotoAt,
} from "@/lib/reviews/photo-selection";
import { useTranslations } from "@/lib/i18n/context";

export type ReviewPhotoFieldError =
  | "tooMany"
  | "tooLarge"
  | "tooLargeTotal"
  | "badFormat"
  | "invalid"
  | "required"
  | undefined;

type PreviewItem = {
  id: string;
  file: File;
  url: string;
};

function previewUrlFor(file: File): string {
  if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
    return URL.createObjectURL(file);
  }
  return `blob:preview-${file.name}-${file.size}`;
}

function revokePreviewUrl(url: string) {
  if (typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
    URL.revokeObjectURL(url);
  }
}

/**
 * File[] (via PreviewItem[]) is the single source of truth for previews, counter,
 * consent, and submit. Parent remounts with `key` to clear after success.
 * The picker has no `name` — parent appends files from onFilesChange into FormData.
 */
export function ReviewPhotoField({
  error,
  consentError,
  disabled,
  onFilesChange,
}: {
  error?: ReviewPhotoFieldError | string;
  consentError?: boolean;
  disabled?: boolean;
  onFilesChange?: (files: File[]) => void;
}) {
  const { t } = useTranslations();
  const inputId = useId();
  const consentId = useId();
  const liveId = useId();
  const [items, setItems] = useState<PreviewItem[]>([]);
  const [pickerKey, setPickerKey] = useState(0);
  const [localError, setLocalError] = useState<string | null>(null);

  function commit(nextItems: PreviewItem[]) {
    setItems(nextItems);
    onFilesChange?.(nextItems.map((item) => item.file));
  }

  function onPick(list: FileList | null) {
    if (!list) return;
    const currentFiles = items.map((item) => item.file);
    const result = mergeReviewPhotoSelection(currentFiles, Array.from(list));
    if (result.error) {
      setLocalError(t(`reviews.form.field.photos.${result.error}`));
    } else {
      setLocalError(null);
    }

    const kept = new Set(result.files);
    for (const item of items) {
      if (!kept.has(item.file)) revokePreviewUrl(item.url);
    }

    const previousByFile = new Map(items.map((item) => [item.file, item]));
    const nextItems = result.files.map((file) => {
      const existing = previousByFile.get(file);
      if (existing) return existing;
      return {
        id: `${file.name}-${file.size}-${file.lastModified}-${Math.random()}`,
        file,
        url: previewUrlFor(file),
      };
    });

    commit(nextItems);
    // Remount picker so the same file can be re-selected after removal.
    setPickerKey((key) => key + 1);
  }

  function removeAt(index: number) {
    const target = items[index];
    if (target) revokePreviewUrl(target.url);
    const nextFiles = removeReviewPhotoAt(
      items.map((item) => item.file),
      index,
    );
    const remaining = items.filter((_, i) => i !== index);
    const byFile = new Map(remaining.map((item) => [item.file, item]));
    commit(nextFiles.flatMap((file) => {
      const item = byFile.get(file);
      return item ? [item] : [];
    }));
    setLocalError(null);
  }

  const serverError =
    error && typeof error === "string"
      ? t(`reviews.form.field.photos.${error}` as "reviews.form.field.photos.tooMany")
      : null;
  const message = serverError || localError;
  const hasPhotos = items.length > 0;

  return (
    <div className="grid gap-3" data-component="ReviewPhotoField">
      <div className="flex items-baseline justify-between gap-3">
        <label
          htmlFor={inputId}
          className="text-xs font-semibold uppercase tracking-[0.14em] text-foreground/62"
        >
          {t("reviews.photosLabel")}{" "}
          <span className="normal-case tracking-normal text-foreground/40">
            ({t("reviews.optional")})
          </span>
        </label>
        <span
          className="text-xs tabular-nums text-foreground/45"
          aria-live="polite"
          data-testid="review-photo-count"
        >
          {items.length}/{REVIEW_PHOTO_LIMITS.maxFiles}
        </span>
      </div>

      <input
        key={pickerKey}
        id={inputId}
        type="file"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        multiple
        disabled={disabled}
        className="block w-full text-sm file:mr-3 file:border file:border-foreground/16 file:bg-background file:px-3 file:py-2 file:text-xs file:font-semibold file:uppercase file:tracking-[0.08em]"
        onChange={(event) => onPick(event.target.files)}
        aria-describedby={message ? liveId : undefined}
        aria-invalid={Boolean(message)}
        data-testid="review-photo-picker"
      />

      {hasPhotos ? (
        <ul className="grid grid-cols-3 gap-3 sm:max-w-md" data-testid="review-photo-previews">
          {items.map((item, index) => (
            <li key={item.id} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview only */}
              <img
                src={item.url}
                alt=""
                width={120}
                height={120}
                className="aspect-square w-full object-cover"
              />
              <button
                type="button"
                className="absolute right-1 top-1 min-h-11 min-w-11 bg-background/90 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide"
                onClick={() => removeAt(index)}
                aria-label={t("reviews.photosRemove", { index: index + 1 })}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <div id={liveId} className="min-h-5 text-sm text-couture-red" aria-live="polite">
        {message}
      </div>

      {hasPhotos ? (
        <label
          htmlFor={consentId}
          className="group flex min-h-11 cursor-pointer items-start gap-3 text-sm leading-6 text-foreground/70"
        >
          <span className="relative grid size-11 shrink-0 place-items-center">
            <input
              id={consentId}
              name="photosConsent"
              type="checkbox"
              value="on"
              required
              disabled={disabled}
              className="peer sr-only"
              aria-invalid={consentError}
            />
            <span
              aria-hidden="true"
              className="grid size-5 place-items-center border border-foreground/40 bg-background transition-colors group-focus-within:outline group-focus-within:outline-2 group-focus-within:outline-offset-4 group-focus-within:outline-couture-red peer-checked:border-couture-red peer-checked:[&_svg]:opacity-100 peer-disabled:opacity-50 motion-reduce:transition-none"
            >
              <Check
                weight="bold"
                className="size-3.5 text-couture-red opacity-0 transition-opacity motion-reduce:transition-none"
              />
            </span>
          </span>
          <span className="pt-2">{t("reviews.photosConsent")}</span>
        </label>
      ) : null}
      {hasPhotos && consentError ? (
        <p className="text-sm text-couture-red">{t("reviews.form.field.photosConsent.required")}</p>
      ) : null}
    </div>
  );
}
