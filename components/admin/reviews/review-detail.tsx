"use client";

import Image from "next/image";
import { useState, useTransition } from "react";
import { X } from "lucide-react";

import {
  changeProductReviewLocaleAction,
  translateProductReviewAction,
} from "@/app/admin/actions/reviews";
import {
  AdminLocaleTabs,
  type AdminLocaleTab,
} from "@/components/admin/shared/admin-locale-workspace";
import { useAdminToast } from "@/components/admin/shared/admin-toast";
import {
  AdminButton,
  AdminConfirmModal,
  AdminIconButton,
  AdminLongTextField,
  AdminPanel,
  AdminSelectControl,
  AdminTextField,
  AdminUnsavedBar,
} from "@/components/synarava-cms";
import { ReviewStars } from "@/components/reviews/review-stars";
import { formatAdminDate } from "@/lib/format/admin-date";
import { REVIEW_UPLOAD_SIGNAL_LABELS } from "@/lib/reviews/photo-config";
import type { AdminReviewListItem } from "@/lib/reviews/queries";
import {
  reviewLanguage,
  reviewLanguageLabel,
  reviewLocaleView,
  reviewOriginalLanguages,
} from "@/lib/reviews/translations";

import {
  ORIGINAL_LOCALE,
  reviewsDraftStore,
  saveReview,
  savedCopy,
  useReviewsDrafts,
  type DraftCopy,
} from "./use-reviews-drafts";

export function ReviewProductPhoto({ src, size }: { src: string | null; size: number }) {
  const box = { width: size, height: size };
  return src ? (
    <Image src={src} alt="" {...box} className="shrink-0 rounded-[10px] object-cover" style={box} />
  ) : (
    <span className="shrink-0 rounded-[10px]" style={{ ...box, background: "var(--glass-note-bg)" }} />
  );
}

export function ReviewDetail({
  item,
  localeTabs,
  requiredLocales,
  pending,
  onPublish,
  onHide,
  onRemovePhoto,
  onItemChange,
}: {
  item: AdminReviewListItem;
  localeTabs: readonly AdminLocaleTab[];
  requiredLocales: readonly string[];
  pending: boolean;
  onPublish: () => void;
  onHide: () => void;
  onRemovePhoto: (photoId: string) => void;
  onItemChange: (patch: Partial<AdminReviewListItem>) => void;
}) {
  const { pushToast } = useAdminToast();
  const drafts = useReviewsDrafts();
  const [translating, setTranslating] = useState<string | null>(null);
  const [active, setActive] = useState(ORIGINAL_LOCALE);
  const [replaceLocale, setReplaceLocale] = useState<string | null>(null);
  const [discardOpen, setDiscardOpen] = useState(false);
  /** Shown only while the drafts are the ones that failed. */
  const [saveError, setSaveError] = useState<{ drafts: unknown; message?: string } | null>(null);
  const [shimmer, setShimmer] = useState(false);
  const [isPending, startTransition] = useTransition();
  const busy = pending || isPending;

  const language = reviewLanguage(item);
  const firstName = item.authorName.split(" ")[0];
  const locales = localeTabs.map((tab) => tab.code.toLowerCase());
  const rows = locales.map((code) => ({ code, ...reviewLocaleView(item, code) }));
  const todo = rows.filter((row) => row.state === "missing" || row.state === "wrong");
  const blocking = todo.filter(
    (row) => row.state === "missing" && requiredLocales.includes(row.code),
  );
  const signals = [...new Set(item.signals.map((entry) => entry.signal))].map(
    (signal) =>
      REVIEW_UPLOAD_SIGNAL_LABELS[signal as keyof typeof REVIEW_UPLOAD_SIGNAL_LABELS]?.en ?? signal,
  );
  const dirtyLocales = reviewsDraftStore.dirtyLocales(item.id);
  const originalDirty = dirtyLocales.includes(ORIGINAL_LOCALE);
  const unsaved = dirtyLocales.length > 0;
  const unsavedHint = unsaved ? "Save or discard your changes first" : undefined;
  const unsavedLanguages = [ORIGINAL_LOCALE, ...locales]
    .filter((locale) => dirtyLocales.includes(locale))
    .map((locale) => (locale === ORIGINAL_LOCALE ? "Original" : locale.toUpperCase()))
    .join(", ");
  const emptyChanged = dirtyLocales.find((locale) => {
    const copy = reviewsDraftStore.readCopy(item.id, locale, savedCopy(item, locale));
    return !copy.body.trim();
  });

  function writeField(locale: string, field: "title" | "body", value: string) {
    reviewsDraftStore.set(item.id, locale, field, value, savedCopy(item, locale));
  }

  function applyTranslation(code: string, title: string, body: string) {
    const saved = savedCopy(item, code);
    reviewsDraftStore.set(item.id, code, "title", title, saved);
    reviewsDraftStore.set(item.id, code, "body", body, saved);
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduceMotion) {
      setShimmer(true);
      window.setTimeout(() => setShimmer(false), 1600);
    }
    pushToast({ message: "Draft ready. Check it and press Save.", tone: "success" });
  }

  function translate(code: string) {
    if (originalDirty) return;
    setActive(code);
    setTranslating(code);
    startTransition(async () => {
      const result = await translateProductReviewAction(item.id, code);
      if (result.error || result.body === undefined) {
        pushToast({ message: result.error ?? "Could not translate.", tone: "error" });
        setTranslating(null);
        return;
      }
      applyTranslation(code, result.title ?? "", result.body);
      setTranslating(null);
    });
  }

  function requestTranslate(code: string) {
    if (originalDirty) return;
    if (reviewsDraftStore.getCopy(item.id, code)) {
      setReplaceLocale(code);
      return;
    }
    translate(code);
  }

  function changeLanguage(locale: string) {
    startTransition(async () => {
      const result = await changeProductReviewLocaleAction(item.id, locale);
      if (result.error) pushToast({ message: result.error, tone: "error" });
      if (result.translations) {
        onItemChange({ locale, localeConfirmed: true, translations: result.translations });
        pushToast({ message: result.success ?? "Language changed.", tone: "success" });
      }
    });
  }

  function onSave() {
    if (emptyChanged) return;
    startTransition(async () => {
      const result = await saveReview({
        reviewId: item.id,
        item,
        onItemChange,
      });
      if (!result.saved) {
        setSaveError({ drafts: reviewsDraftStore.getSnapshot(), message: result.error });
        if (result.error) pushToast({ message: result.error, tone: "error" });
        return;
      }
      pushToast({ message: "Saved.", tone: "success" });
    });
  }

  const tab = rows.find((row) => row.code === active);
  const shown = reviewsDraftStore.readCopy(item.id, active, savedCopy(item, active));
  const ownLanguage = Boolean(tab && tab.state === "own");

  return (
    <article className="flex min-w-0 flex-1 flex-col" data-component="ReviewDetail">
      <div className="flex-1 px-5 py-6 md:px-9 md:py-7">
        <header className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <ReviewProductPhoto src={item.productImageUrl} size={56} />
          <div className="min-w-0 flex-1">
            <h2 className="adm-glass__section-title !text-base">{item.authorName}</h2>
            <p className="adm-glass__caption break-words">
              {item.productName}, {formatAdminDate(item.createdAt)}
              <br />
              {item.authorEmail}
            </p>
          </div>
          <div className="max-sm:w-full">
            <ReviewStars rating={item.rating} label={`${item.rating} out of 5 stars`} className="size-3.5" />
          </div>
        </header>

        {item.photos.length > 0 ? (
          <ul className="mt-5 flex flex-wrap gap-3">
            {item.photos.map((photo) => (
              <li key={photo.id} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element -- private, session-only route */}
                <img
                  src={`/admin/api/review-photo/${encodeURIComponent(photo.id)}`}
                  alt={`Photo ${photo.position + 1} from ${firstName}`}
                  className="size-24 rounded-xl object-cover"
                />
                <AdminIconButton
                  className="!absolute right-1 top-1"
                  label={`Remove photo ${photo.position + 1}`}
                  tooltip="Remove photo"
                  disabled={busy}
                  onClick={() => onRemovePhoto(photo.id)}
                >
                  <X className="size-3.5" aria-hidden="true" />
                </AdminIconButton>
              </li>
            ))}
          </ul>
        ) : null}

        {signals.length > 0 ? (
          <p className="adm-glass__note adm-glass__note--warn mt-5">
            <span className="adm-glass__warn-mark" aria-hidden="true">!</span>
            <span>Check the photos before publishing: {signals.join(", ")}.</span>
          </p>
        ) : null}

        <AdminPanel.Root className="mt-6">
          <AdminPanel.Header className="adm-panel__header--ruled">
            <AdminLocaleTabs
              embedded
              active={active}
              onSelect={setActive}
              locales={[{ code: ORIGINAL_LOCALE, label: "Original" }, ...localeTabs.map((entry, index) => ({ ...entry, code: locales[index] }))]}
              dirtyLocales={dirtyLocales}
              emptyLocales={todo.map((row) => row.code)}
              tabId={(code) => `review-tab-${code}`}
              panelId={() => "review-copy"}
            />
          </AdminPanel.Header>
          <AdminPanel.Body className="adm-inset-x min-h-52 py-5">
            <div role="tabpanel" id="review-copy" aria-labelledby={`review-tab-${active}`}>
              {tab ? (
                <p className="adm-glass__caption">
                  {reviewLanguageLabel(tab.code)}
                  {requiredLocales.includes(tab.code) ? null : ", not public yet"}
                </p>
              ) : (
                <div className="adm-glass__caption flex h-[1lh] items-center gap-1.5">
                  Written in
                  <AdminSelectControl
                    groupClassName="adm-glass__language"
                    aria-label="Language the buyer wrote in"
                    title={unsavedHint ?? "Wrong language? Choose the right one"}
                    value={language}
                    disabled={busy || unsaved}
                    onChange={(event) => changeLanguage(event.target.value)}
                  >
                    {reviewOriginalLanguages([...locales, language]).map((code) => (
                      <option key={code} value={code}>
                        {reviewLanguageLabel(code)}
                      </option>
                    ))}
                  </AdminSelectControl>
                </div>
              )}

              {tab && translating === tab.code ? (
                <p role="status" className="mt-3 text-sm">
                  Translating to {reviewLanguageLabel(tab.code)}…
                </p>
              ) : ownLanguage ? (
                <>
                  <ReviewCopy copy={item} lang={language} />
                  <p className="adm-glass__caption mt-3">
                    Same as the original, no translation needed.
                  </p>
                </>
              ) : (
                <div className={`mt-2 grid max-w-2xl gap-3 ${shimmer ? "adm-glass__copy--shimmer" : ""}`}>
                  <AdminTextField
                    label="Title"
                    value={shown.title}
                    onChange={(event) => writeField(active, "title", event.target.value)}
                  />
                  <AdminLongTextField
                    inline
                    label="Text"
                    value={shown.body}
                    onChange={(value) => writeField(active, "body", value)}
                    rows={5}
                  />
                  {!tab ? (
                    <p className="adm-glass__caption">
                      Translations stay as they are. If the meaning changes, open each language and translate it again.
                    </p>
                  ) : null}
                  {tab && tab.state !== "translated" ? (
                    <p className="adm-glass__note adm-glass__note--warn mt-1 !text-[13px]">
                      {tab.state === "wrong"
                        ? `This text is in ${reviewLanguageLabel(tab.shownIn)}, so visitors do not see it.`
                        : "Not translated yet."}{" "}
                      In {reviewLanguageLabel(tab.code)} the review shows only on its own product page, as the
                      original.
                    </p>
                  ) : null}
                  {tab ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <AdminButton
                        variant="secondary"
                        disabled={busy || originalDirty}
                        onClick={() => requestTranslate(tab.code)}
                      >
                        {tab.state === "translated"
                          ? "Translate again"
                          : `Translate to ${reviewLanguageLabel(tab.code)}`}
                      </AdminButton>
                      {originalDirty ? (
                        <p className="adm-glass__caption">Save the original first</p>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          </AdminPanel.Body>
        </AdminPanel.Root>
      </div>

      {unsaved ? (
        <AdminUnsavedBar
          label={
            emptyChanged
              ? `Add text in ${reviewLanguageLabel(emptyChanged === ORIGINAL_LOCALE ? language : emptyChanged)} before saving.`
              : `Unsaved: ${unsavedLanguages}`
          }
          discardLabel="Discard"
          saveLabel="Save"
          pending={busy}
          error={saveError?.drafts === drafts ? saveError.message : undefined}
          onDiscard={() => setDiscardOpen(true)}
          onSave={onSave}
        />
      ) : (
        <footer className="adm-glass__footer !px-5 md:!px-9">
          <p className="adm-glass__caption">
            {item.status === "PUBLISHED" ? (
              <span className="adm-glass__live">On the site</span>
            ) : blocking.length > 0 ? (
              `To publish, translate to ${blocking.map((row) => reviewLanguageLabel(row.code)).join(" and ")}.`
            ) : item.status === "HIDDEN" ? (
              "Hidden from the site"
            ) : (
              "Ready to publish"
            )}
          </p>
          <div className="flex gap-2">
            {item.status !== "HIDDEN" ? (
              <AdminButton variant="secondary" disabled={busy} onClick={onHide}>
                Hide
              </AdminButton>
            ) : null}
            {item.status !== "PUBLISHED" ? (
              <AdminButton
                disabled={busy || blocking.length > 0}
                onClick={onPublish}
              >
                Publish
              </AdminButton>
            ) : null}
          </div>
        </footer>
      )}

      <AdminConfirmModal
        open={discardOpen}
        title="Discard changes?"
        description="This review goes back to its last saved text."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        tone="danger"
        onCancel={() => setDiscardOpen(false)}
        onConfirm={() => {
          reviewsDraftStore.discardReview(item.id);
          setDiscardOpen(false);
        }}
      />
      <AdminConfirmModal
        open={Boolean(replaceLocale)}
        title="Replace your unsaved text?"
        confirmLabel="Replace"
        cancelLabel="Keep editing"
        description="Translate will put new text in this language. Your unsaved edits here will be replaced."
        onCancel={() => setReplaceLocale(null)}
        onConfirm={() => {
          const code = replaceLocale;
          setReplaceLocale(null);
          if (code) translate(code);
        }}
      />
    </article>
  );
}

function ReviewCopy({ copy, lang }: { copy: DraftCopy; lang: string }) {
  return (
    <div lang={lang} className="mt-3 max-w-[60ch] text-pretty text-[17px] leading-relaxed">
      {copy.title ? <p className="mb-1 font-semibold">{copy.title}</p> : null}
      <p className="whitespace-pre-wrap">{copy.body || "No text, only a rating."}</p>
    </div>
  );
}
