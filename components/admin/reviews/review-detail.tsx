"use client";

import Image from "next/image";
import { useState, useTransition } from "react";
import { Sparkles, X } from "lucide-react";

import {
  changeProductReviewLocaleAction,
  saveProductReviewOriginalAction,
  saveProductReviewTranslationAction,
  translateProductReviewAction,
} from "@/app/admin/actions/reviews";
import { useAdminToast } from "@/components/admin/shared/admin-toast";
import {
  AdminButton,
  AdminIconButton,
  AdminLongTextField,
  AdminSelectControl,
  AdminTextField,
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

type Copy = { title: string; body: string };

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
  locales,
  requiredLocales,
  pending,
  onPublish,
  onHide,
  onRemovePhoto,
  onItemChange,
}: {
  item: AdminReviewListItem;
  /** Every language the site has, Draft ones too. */
  locales: readonly string[];
  /** Published languages: visitors see these, and publishing needs them. */
  requiredLocales: readonly string[];
  pending: boolean;
  onPublish: () => void;
  onHide: () => void;
  onRemovePhoto: (photoId: string) => void;
  onItemChange: (patch: Partial<AdminReviewListItem>) => void;
}) {
  const { pushToast } = useAdminToast();
  const [translating, setTranslating] = useState<string | null>(null);
  /** A locale code, or "original" for the buyer's own words. */
  const [editing, setEditing] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const busy = pending || isPending;

  const language = reviewLanguage(item);
  const firstName = item.authorName.split(" ")[0];
  const rows = locales.map((code) => ({ code, ...reviewLocaleView(item, code) }));
  const todo = rows.filter((row) => row.state === "missing" || row.state === "wrong");
  const blocking = todo.filter(
    (row) => row.state === "missing" && requiredLocales.includes(row.code),
  );
  const signals = [...new Set(item.signals.map((entry) => entry.signal))].map(
    (signal) =>
      REVIEW_UPLOAD_SIGNAL_LABELS[signal as keyof typeof REVIEW_UPLOAD_SIGNAL_LABELS]?.en ?? signal,
  );

  function translate(codes: string[]) {
    startTransition(async () => {
      for (const code of codes) {
        setTranslating(code);
        const result = await translateProductReviewAction(item.id, code);
        // Even a failed translation may have corrected the original language.
        if (result.copy) onItemChange(result.copy);
        if (result.error) {
          pushToast({ message: result.error, tone: "error" });
          break;
        }
        pushToast({ message: result.success ?? "Translated.", tone: "success" });
      }
      setTranslating(null);
    });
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

  function saveCopy(target: string, copy: Copy) {
    startTransition(async () => {
      const isOriginal = target === "original";
      const formData = new FormData();
      formData.set(isOriginal ? "id" : "reviewId", item.id);
      formData.set("locale", target);
      formData.set("title", copy.title);
      formData.set("body", copy.body);
      const result = isOriginal
        ? await saveProductReviewOriginalAction(formData)
        : await saveProductReviewTranslationAction(formData);
      if (result.error) {
        pushToast({ message: result.error, tone: "error" });
        return;
      }
      onItemChange(
        isOriginal
          ? copy
          : {
              translations: [
                ...item.translations.filter((row) => row.locale.toLowerCase() !== target),
                { locale: target, ...copy },
              ],
            },
      );
      setEditing(null);
      pushToast({ message: result.success ?? "Saved.", tone: "success" });
    });
  }

  return (
    <article className="flex min-w-0 flex-1 flex-col" data-component="ReviewDetail">
      <div className="flex-1 px-5 py-6 md:px-9 md:py-7">
        <header className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <ReviewProductPhoto src={item.productImageUrl} size={56} />
          <div className="min-w-0 flex-1">
            <h2 className="adm-glass__section-title flex flex-wrap items-center gap-x-1.5 !text-base">
              {item.authorName} wrote in
              <AdminSelectControl
                groupClassName="adm-glass__language"
                aria-label="Language the buyer wrote in"
                title="Wrong language? Choose the right one"
                value={language}
                disabled={busy}
                onChange={(event) => changeLanguage(event.target.value)}
              >
                {reviewOriginalLanguages([...locales, language]).map((code) => (
                  <option key={code} value={code}>
                    {reviewLanguageLabel(code)}
                  </option>
                ))}
              </AdminSelectControl>
            </h2>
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

        {editing === "original" ? (
          <CopyEditor
            initial={item}
            busy={busy}
            note="Translations stay as they are. If the meaning changes, open each one and translate it again."
            onCancel={() => setEditing(null)}
            onSave={(copy) => saveCopy("original", copy)}
          />
        ) : (
          <div
            lang={language}
            className="mt-6 max-w-[44ch] text-pretty text-[21px] leading-[1.45] tracking-[-0.012em]"
          >
            {item.title ? <p className="mb-1 font-semibold">{item.title}</p> : null}
            <p className="whitespace-pre-wrap">{item.body || "No text, only a rating."}</p>
          </div>
        )}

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

        <div className="mb-2 mt-8 flex min-h-[34px] flex-wrap items-center justify-between gap-3">
          <h3 className="adm-glass__section-title">What visitors see</h3>
          {todo.length > 1 ? (
            <AdminButton
              variant="secondary"
              disabled={busy}
              leadingIcon={<Sparkles className="size-3.5" aria-hidden="true" />}
              onClick={() => translate(todo.map((row) => row.code))}
            >
              Translate all {todo.length}
            </AdminButton>
          ) : null}
        </div>
        <ul>
          {rows.map(({ code, state, shownIn }) => {
            const name = reviewLanguageLabel(code);
            const isPublic = requiredLocales.includes(code);
            const row = item.translations.find((entry) => entry.locale.toLowerCase() === code);
            const target = state === "own" ? "original" : code;
            // The buyer's words are filed under this wrong language: translating moves them first.
            const isMisfiled = state === "missing" && code === item.locale.toLowerCase();
            return (
              <li
                key={code}
                data-locale={code}
                className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-5 gap-y-2 border-t py-4 md:grid-cols-[6.5rem_minmax(0,1fr)_auto]"
                style={{ borderColor: "var(--glass-divider)" }}
              >
                <p className="text-sm font-semibold">
                  {name}
                  {isPublic ? null : (
                    <span className="adm-glass__caption block font-normal">Not public yet</span>
                  )}
                </p>
                <div className="col-span-2 row-start-2 min-w-0 md:col-span-1 md:row-start-auto">
                  {translating === code ? (
                    <p role="status" className="adm-glass__caption !text-sm">Translating to {name}…</p>
                  ) : editing === code ? (
                    <CopyEditor
                      initial={row ?? { title: "", body: "" }}
                      busy={busy}
                      onCancel={() => setEditing(null)}
                      onSave={(copy) => saveCopy(code, copy)}
                      onTranslate={
                        state === "translated"
                          ? () => {
                              setEditing(null);
                              translate([code]);
                            }
                          : undefined
                      }
                    />
                  ) : state === "own" ? (
                    <div lang={language} className="max-w-[68ch] text-sm leading-relaxed">
                      {item.title ? <p className="font-semibold">{item.title}</p> : null}
                      <p className="whitespace-pre-wrap">{item.body}</p>
                      <p lang="en" className="adm-glass__caption mt-1">{firstName}’s own words</p>
                    </div>
                  ) : (
                    <>
                      {state !== "missing" && row ? (
                        <div lang={shownIn} className="max-w-[68ch] text-sm leading-relaxed">
                          {row.title ? <p className="font-semibold">{row.title}</p> : null}
                          <p className="whitespace-pre-wrap">{row.body}</p>
                        </div>
                      ) : null}
                      {state !== "translated" ? (
                        <div className="adm-glass__note adm-glass__note--warn mt-1 flex-wrap !items-center justify-between !py-2 !pl-3.5 !pr-2.5 !text-[13px] font-medium">
                          <span>
                            {item.status === "PUBLISHED" && isPublic
                              ? `Visitors see ${reviewLanguageLabel(shownIn)} here.`
                              : state === "wrong"
                                ? `This text is in ${reviewLanguageLabel(shownIn)}.`
                                : "Not translated yet."}
                          </span>
                          <AdminButton
                            variant="secondary"
                            disabled={busy}
                            onClick={() => translate([code])}
                          >
                            Translate to {name}
                          </AdminButton>
                        </div>
                      ) : null}
                    </>
                  )}
                </div>
                {editing === target || translating === code || isMisfiled ? null : (
                  <button
                    type="button"
                    className="adm-glass__link col-start-2 row-start-1 self-start md:col-start-3"
                    aria-label={state === "own" ? `Edit ${firstName}’s own words` : `Edit ${name} text`}
                    disabled={busy}
                    onClick={() => setEditing(target)}
                  >
                    Edit
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </div>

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
            <AdminButton disabled={busy || blocking.length > 0} onClick={onPublish}>
              Publish
            </AdminButton>
          ) : null}
        </div>
      </footer>
    </article>
  );
}

function CopyEditor({
  initial,
  busy,
  note,
  onCancel,
  onSave,
  onTranslate,
}: {
  initial: Copy;
  busy: boolean;
  note?: string;
  onCancel: () => void;
  onSave: (copy: Copy) => void;
  onTranslate?: () => void;
}) {
  const [title, setTitle] = useState(initial.title);
  const [body, setBody] = useState(initial.body);
  return (
    <div className="mt-2 grid max-w-2xl gap-3">
      <AdminTextField label="Title" value={title} onChange={(event) => setTitle(event.target.value)} />
      <AdminLongTextField inline label="Text" value={body} onChange={setBody} rows={5} />
      {note ? <p className="adm-glass__caption">{note}</p> : null}
      <div className="flex gap-2">
        <AdminButton disabled={busy || !body.trim()} onClick={() => onSave({ title, body })}>
          Save
        </AdminButton>
        <AdminButton variant="secondary" disabled={busy} onClick={onCancel}>
          Cancel
        </AdminButton>
        {onTranslate ? (
          <AdminButton variant="secondary" disabled={busy} onClick={onTranslate}>
            Translate again
          </AdminButton>
        ) : null}
      </div>
    </div>
  );
}
