"use client";

import { Star } from "@phosphor-icons/react/ssr";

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
}: {
  productSlug: string;
  locale: Locale;
  state: ProductReviewActionState;
  formAction: (formData: FormData) => void;
  pending: boolean;
  selectedRating: number;
  onSelectRating: (rating: number) => void;
  formTimingToken: string;
}) {
  const { t, plural } = useTranslations();
  const notice = state.notice ? t(`reviews.form.${state.notice}`) : null;
  const noticeIsError = Boolean(
    state.notice && state.notice !== "success" && state.notice !== "pendingModeration",
  );

  return (
    <div data-component="ReviewForm">
      <h3 className="font-serif text-2xl">{t("reviews.shareTitle")}</h3>
      <form action={formAction} className="mt-5 grid gap-5">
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
                  className={`size-6 transition-colors group-hover:text-couture-red group-focus-within:outline group-focus-within:outline-2 group-focus-within:outline-offset-4 group-focus-within:outline-couture-red ${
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
            minLength={10}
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
        />

        {notice && noticeIsError ? (
          <p role="alert" className="text-sm text-couture-red">
            {notice}
          </p>
        ) : null}
        {notice && !noticeIsError ? (
          <p
            role="status"
            data-testid="review-thanks"
            className={
              state.notice === "pendingModeration" || state.notice === "success"
                ? "border border-foreground/12 bg-foreground/[0.04] px-4 py-4 font-serif text-base leading-7 text-foreground"
                : "text-sm text-foreground/72"
            }
          >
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
