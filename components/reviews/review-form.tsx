"use client";

import { CheckCircle, Star } from "@phosphor-icons/react/ssr";
import { useEffect, useRef } from "react";

import type { ProductReviewActionState } from "@/app/actions/product-reviews";
import { ReviewPhotoField } from "@/components/reviews/review-photo-field";
import { ArtifactButton } from "@/components/ui";
import { useTranslations } from "@/lib/i18n/context";
import type { Locale } from "@/lib/i18n/locales";

export function ReviewForm({
  productSlug,
  locale,
  state,
  formAction,
  pending,
  selectedRating,
  onSelectRating,
  formTimingToken,
  formResetKey,
  photoResetToken,
  showThanks,
  thanksNotice,
  onFilesChange,
  onResumeEditing,
}: {
  productSlug: string;
  locale: Locale;
  state: ProductReviewActionState;
  formAction: (formData: FormData) => void;
  pending: boolean;
  selectedRating: number;
  onSelectRating: (rating: number) => void;
  formTimingToken: string;
  formResetKey: number;
  photoResetToken: number;
  showThanks: boolean;
  thanksNotice: "success" | "pendingModeration" | null;
  onFilesChange?: (files: File[]) => void;
  onResumeEditing?: () => void;
}) {
  const { t, plural } = useTranslations();
  const thanksRef = useRef<HTMLDivElement>(null);
  const notice = state.notice ? t(`reviews.form.${state.notice}`) : null;
  const noticeIsError = Boolean(
    state.notice && state.notice !== "success" && state.notice !== "pendingModeration",
  );

  useEffect(() => {
    if (!showThanks || !thanksRef.current) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    thanksRef.current.focus({ preventScroll: true });
    if (reduceMotion) {
      thanksRef.current.scrollIntoView({ block: "nearest" });
    } else {
      thanksRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [showThanks, thanksNotice, formResetKey]);

  return (
    <div data-component="ReviewForm">
      <h3 className="font-serif text-2xl">{t("reviews.shareTitle")}</h3>

      {showThanks && thanksNotice ? (
        <div
          ref={thanksRef}
          role="status"
          tabIndex={-1}
          data-testid="review-thanks"
          className="mt-5 scroll-mt-24 border border-couture-red/25 bg-couture-red/10 px-5 py-5 outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-couture-red"
        >
          <div className="flex items-start gap-3">
            <CheckCircle
              weight="fill"
              className="mt-0.5 size-7 shrink-0 text-couture-red"
              aria-hidden="true"
            />
            <div>
              <p className="font-serif text-xl text-foreground">{t("reviews.form.thanksTitle")}</p>
              <p className="mt-2 text-sm leading-6 text-foreground/80">
                {t(`reviews.form.${thanksNotice}`)}
              </p>
            </div>
          </div>
        </div>
      ) : null}

      <form
        key={formResetKey}
        className="mt-5 grid gap-5"
        onInput={onResumeEditing}
        onChange={onResumeEditing}
        onSubmit={(event) => {
          // preventDefault keeps values on validation errors; success remounts via formResetKey.
          event.preventDefault();
          formAction(new FormData(event.currentTarget));
        }}
      >
        <input type="hidden" name="productSlug" value={productSlug} />
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="formTiming" value={formTimingToken} />
        {/* Honeypot — leave empty */}
        <div className="absolute left-[-10000px] top-0 h-px w-px overflow-hidden" aria-hidden="true">
          <label>
            Company
            <input type="text" name="company" tabIndex={-1} autoComplete="off" />
          </label>
        </div>
        <div>
          <span className="text-xs font-semibold uppercase tracking-[0.14em] text-foreground/62">
            {t("reviews.ratingLabel")}
          </span>
          <div role="radiogroup" aria-label={t("reviews.ratingLabel")} className="mt-2 flex w-fit gap-1">
            {[1, 2, 3, 4, 5].map((value) => (
              <label key={value} className="group grid size-11 cursor-pointer place-items-center">
                <input
                  className="sr-only"
                  type="radio"
                  name="rating"
                  value={value}
                  required
                  checked={selectedRating === value}
                  onChange={() => onSelectRating(value)}
                  aria-label={plural("reviews.star", value)}
                />
                <Star
                  weight={value <= selectedRating ? "fill" : "regular"}
                  className={`size-6 transition-colors group-hover:text-couture-red group-focus-within:outline group-focus-within:outline-2 group-focus-within:outline-offset-4 group-focus-within:outline-couture-red motion-reduce:transition-none ${
                    value <= selectedRating ? "text-couture-red" : "text-foreground/28"
                  }`}
                  aria-hidden="true"
                />
              </label>
            ))}
          </div>
          {state.fieldErrors?.rating ? (
            <p className="mt-1 text-sm text-couture-red">
              {t(`reviews.form.field.${state.fieldErrors.rating}`)}
            </p>
          ) : null}
        </div>
        <label className="grid gap-2">
          <span className="text-xs font-semibold uppercase tracking-[0.14em] text-foreground/62">
            {t("reviews.nameLabel")}
          </span>
          <input
            className="border border-foreground/16 bg-background px-4 py-3 text-sm outline-none transition-colors placeholder:text-foreground/38 focus:border-couture-red"
            name="authorName"
            maxLength={80}
            required
            autoComplete="name"
            placeholder={t("reviews.namePlaceholder")}
            aria-invalid={Boolean(state.fieldErrors?.authorName)}
          />
          {state.fieldErrors?.authorName ? (
            <span className="text-sm text-couture-red">
              {t(`reviews.form.field.${state.fieldErrors.authorName}`)}
            </span>
          ) : null}
        </label>
        <div className="grid gap-2">
          <label className="grid gap-2">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-foreground/62">
              {t("reviews.emailLabel")}
            </span>
            <input
              className="border border-foreground/16 bg-background px-4 py-3 text-sm outline-none transition-colors placeholder:text-foreground/38 focus:border-couture-red"
              name="authorEmail"
              type="email"
              maxLength={200}
              required
              autoComplete="email"
              placeholder={t("reviews.emailPlaceholder")}
              aria-invalid={Boolean(state.fieldErrors?.authorEmail)}
            />
          </label>
          {state.fieldErrors?.authorEmail ? (
            <span className="text-sm text-couture-red">
              {t(`reviews.form.field.${state.fieldErrors.authorEmail}`)}
            </span>
          ) : null}
          <span className="text-xs text-foreground/45">{t("reviews.emailPrivateNotice")}</span>
        </div>
        <label className="grid gap-2">
          <span className="text-xs font-semibold uppercase tracking-[0.14em] text-foreground/62">
            {t("reviews.titleLabel")}{" "}
            <span className="normal-case tracking-normal text-foreground/40">
              ({t("reviews.optional")})
            </span>
          </span>
          <input
            className="border border-foreground/16 bg-background px-4 py-3 text-sm outline-none transition-colors placeholder:text-foreground/38 focus:border-couture-red"
            name="title"
            maxLength={120}
            placeholder={t("reviews.titlePlaceholder")}
            aria-invalid={Boolean(state.fieldErrors?.title)}
          />
          {state.fieldErrors?.title ? (
            <span className="text-sm text-couture-red">
              {t(`reviews.form.field.${state.fieldErrors.title}`)}
            </span>
          ) : null}
        </label>
        <label className="grid gap-2">
          <span className="text-xs font-semibold uppercase tracking-[0.14em] text-foreground/62">
            {t("reviews.bodyLabel")}{" "}
            <span className="normal-case tracking-normal text-foreground/40">
              ({t("reviews.optional")})
            </span>
          </span>
          <textarea
            className="min-h-32 resize-y border border-foreground/16 bg-background px-4 py-3 text-sm leading-6 outline-none transition-colors placeholder:text-foreground/38 focus:border-couture-red"
            name="body"
            minLength={3}
            maxLength={2000}
            placeholder={t("reviews.bodyPlaceholder")}
            aria-invalid={Boolean(state.fieldErrors?.body)}
          />
          {state.fieldErrors?.body ? (
            <span className="text-sm text-couture-red">
              {t(`reviews.form.field.${state.fieldErrors.body}`)}
            </span>
          ) : null}
        </label>

        <ReviewPhotoField
          disabled={pending}
          error={state.fieldErrors?.photos}
          consentError={Boolean(state.fieldErrors?.photosConsent)}
          resetToken={photoResetToken}
          onFilesChange={onFilesChange}
        />

        {notice && noticeIsError ? (
          <p role="alert" className="text-sm text-couture-red">
            {notice}
          </p>
        ) : null}
        <ArtifactButton type="submit" disabled={pending} size="md" className="w-fit">
          {pending ? t("reviews.publishing") : t("reviews.publish")}
        </ArtifactButton>
        <p className="max-w-[60ch] text-xs leading-5 text-foreground/45">
          {t("reviews.storedNotice")}
        </p>
      </form>
    </div>
  );
}
