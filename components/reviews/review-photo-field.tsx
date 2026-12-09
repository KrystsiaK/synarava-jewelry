"use client";

import { useId, useRef, useState } from "react";

import { REVIEW_PHOTO_LIMITS } from "@/lib/reviews/photo-config";
import { useTranslations } from "@/lib/i18n/context";

export type ReviewPhotoFieldError =
  | "tooMany"
  | "tooLarge"
  | "tooLargeTotal"
  | "badFormat"
  | "invalid"
  | "required"
  | undefined;

type Preview = {
  id: string;
  file: File;
  url: string;
};

export function ReviewPhotoField({
  error,
  consentError,
  disabled,
}: {
  error?: ReviewPhotoFieldError | string;
  consentError?: boolean;
  disabled?: boolean;
}) {
  const { t } = useTranslations();
  const inputId = useId();
  const consentId = useId();
  const liveId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [previews, setPreviews] = useState<Preview[]>([]);
  const [localError, setLocalError] = useState<string | null>(null);

  function syncInput(next: Preview[]) {
    if (!inputRef.current) return;
    const transfer = new DataTransfer();
    for (const item of next) transfer.items.add(item.file);
    inputRef.current.files = transfer.files;
  }

  function onPick(files: FileList | null) {
    if (!files) return;
    const incoming = Array.from(files);
    // Count every part including empties — mirror server rule.
    if (previews.length + incoming.length > REVIEW_PHOTO_LIMITS.maxFiles) {
      setLocalError(t("reviews.form.field.photos.tooMany"));
      return;
    }
    let total = previews.reduce((sum, item) => sum + item.file.size, 0);
    const accepted: Preview[] = [];
    for (const file of incoming) {
      if (file.size > REVIEW_PHOTO_LIMITS.maxBytesPerFile) {
        setLocalError(t("reviews.form.field.photos.tooLarge"));
        continue;
      }
      total += file.size;
      if (total > REVIEW_PHOTO_LIMITS.maxBytesTotal) {
        setLocalError(t("reviews.form.field.photos.tooLargeTotal"));
        break;
      }
      accepted.push({
        id: `${file.name}-${file.size}-${file.lastModified}-${Math.random()}`,
        file,
        url: URL.createObjectURL(file),
      });
    }
    if (accepted.length === 0) return;
    setPreviews((current) => {
      const next = [...current, ...accepted].slice(0, REVIEW_PHOTO_LIMITS.maxFiles);
      syncInput(next);
      return next;
    });
    if (!localError) setLocalError(null);
  }

  function removeAt(id: string) {
    setPreviews((current) => {
      const target = current.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.url);
      const next = current.filter((item) => item.id !== id);
      syncInput(next);
      return next;
    });
    setLocalError(null);
  }

  const serverError =
    error && typeof error === "string"
      ? t(`reviews.form.field.photos.${error}` as "reviews.form.field.photos.tooMany")
      : null;
  const message = serverError || localError;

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
        <span className="text-xs tabular-nums text-foreground/45" aria-live="polite">
          {previews.length}/{REVIEW_PHOTO_LIMITS.maxFiles}
        </span>
      </div>

      <input
        ref={inputRef}
        id={inputId}
        name="photos"
        type="file"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        multiple
        disabled={disabled}
        className="block w-full text-sm file:mr-3 file:border file:border-foreground/16 file:bg-background file:px-3 file:py-2 file:text-xs file:font-semibold file:uppercase file:tracking-[0.08em]"
        onChange={(event) => {
          onPick(event.target.files);
          // Allow re-selecting the same file after removal.
          event.currentTarget.value = "";
        }}
        aria-describedby={message ? liveId : undefined}
        aria-invalid={Boolean(message)}
      />

      {previews.length > 0 ? (
        <ul className="grid grid-cols-3 gap-3 sm:max-w-md">
          {previews.map((item, index) => (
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
                className="absolute right-1 top-1 bg-background/90 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide"
                onClick={() => removeAt(item.id)}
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

      <label htmlFor={consentId} className="flex gap-3 text-sm leading-6 text-foreground/70">
        <input
          id={consentId}
          name="photosConsent"
          type="checkbox"
          value="on"
          disabled={disabled}
          className="mt-1 size-4 shrink-0"
          aria-invalid={consentError}
        />
        <span>{t("reviews.photosConsent")}</span>
      </label>
      {consentError ? (
        <p className="text-sm text-couture-red">{t("reviews.form.field.photosConsent.required")}</p>
      ) : null}
    </div>
  );
}
