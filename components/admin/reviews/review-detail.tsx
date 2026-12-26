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
import {
  AdminLocaleTabs,
  type AdminLocaleTab,
} from "@/components/admin/shared/admin-locale-workspace";
import { useAdminToast } from "@/components/admin/shared/admin-toast";
import {
  AdminButton,
  AdminIconButton,
  AdminLongTextField,
  AdminPanel,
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

const ORIGINAL = "original";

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
  /** Every language the site has, Draft ones too. */
  localeTabs: readonly AdminLocaleTab[];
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
  /** The open tab: the buyer's own words or one site language. */
  const [active, setActive] = useState(ORIGINAL);
  const [isEditing, setIsEditing] = useState(false);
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

  function translate(codes: string[]) {
    if (codes.length === 1) openTab(codes[0]);
    // Outside the transition: inside it React holds the update back until the translation is done.
    setTranslating(codes[0]);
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
      const isOriginal = target === ORIGINAL;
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
      setIsEditing(false);
      pushToast({ message: result.success ?? "Saved.", tone: "success" });
    });
  }

  function openTab(code: string) {
    setActive(code);
    setIsEditing(false);
  }

  const tab = rows.find((row) => row.code === active);
  const copy = tab ? item.translations.find((row) => row.locale.toLowerCase() === active) : item;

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
              onSelect={openTab}
              locales={[{ code: ORIGINAL, label: "Original" }, ...localeTabs.map((entry, index) => ({ ...entry, code: locales[index] }))]}
              conflictLocales={todo.map((row) => row.code)}
              conflictHint="Not translated yet"
              tabId={(code) => `review-tab-${code}`}
              panelId={() => "review-copy"}
              trailing={
                todo.some((row) => row.code !== active) ? (
                  <AdminButton
                    variant="secondary"
                    disabled={busy}
                    leadingIcon={<Sparkles className="size-3.5" aria-hidden="true" />}
                    onClick={() => translate(todo.map((row) => row.code))}
                  >
                    {todo.length === 1
                      ? `Translate to ${reviewLanguageLabel(todo[0].code)}`
                      : `Translate all ${todo.length}`}
                  </AdminButton>
                ) : null
              }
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
                </div>
              )}

              {tab && translating === tab.code ? (
                <p role="status" className="mt-3 text-sm">
                  Translating to {reviewLanguageLabel(tab.code)}…
                </p>
              ) : isEditing ? (
                <CopyEditor
                  key={active}
                  initial={copy ?? { title: "", body: "" }}
                  busy={busy}
                  note={
                    tab
                      ? undefined
                      : "Translations stay as they are. If the meaning changes, open each language and translate it again."
                  }
                  onCancel={() => setIsEditing(false)}
                  onSave={(next) => saveCopy(active, next)}
                />
              ) : !tab || tab.state === "own" ? (
                <>
                  <ReviewCopy copy={item} lang={language} />
                  {tab ? (
                    <p className="adm-glass__caption mt-3">
                      Same as the original, no translation needed.
                    </p>
                  ) : (
                    <div className="mt-4">
                      <AdminButton variant="secondary" disabled={busy} onClick={() => setIsEditing(true)}>
                        Edit
                      </AdminButton>
                    </div>
                  )}
                </>
              ) : (
                <>
                  {tab.state !== "missing" && copy ? <ReviewCopy copy={copy} lang={tab.shownIn} /> : null}
                  {tab.state !== "translated" ? (
                    <p className="adm-glass__note adm-glass__note--warn mt-3 !text-[13px]">
                      {tab.state === "wrong"
                        ? `This text is in ${reviewLanguageLabel(tab.shownIn)}, so visitors do not see it.`
                        : "Not translated yet."}{" "}
                      In {reviewLanguageLabel(tab.code)} the review shows only on its own product page, as the
                      original.
                    </p>
                  ) : null}
                  <div className="mt-4 flex flex-wrap gap-2">
                    <AdminButton
                      variant="secondary"
                      disabled={busy}
                      onClick={() => translate([tab.code])}
                    >
                      {tab.state === "translated"
                        ? "Translate again"
                        : `Translate to ${reviewLanguageLabel(tab.code)}`}
                    </AdminButton>
                    {/* The buyer's words are filed under this wrong language: translating moves them first. */}
                    {tab.state === "missing" && tab.code === item.locale.toLowerCase() ? null : (
                      <AdminButton variant="secondary" disabled={busy} onClick={() => setIsEditing(true)}>
                        {tab.state === "missing" ? "Write it yourself" : "Edit"}
                      </AdminButton>
                    )}
                  </div>
                </>
              )}
            </div>
          </AdminPanel.Body>
        </AdminPanel.Root>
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

function ReviewCopy({ copy, lang }: { copy: Copy; lang: string }) {
  return (
    <div lang={lang} className="mt-3 max-w-[60ch] text-pretty text-[17px] leading-relaxed">
      {copy.title ? <p className="mb-1 font-semibold">{copy.title}</p> : null}
      <p className="whitespace-pre-wrap">{copy.body || "No text, only a rating."}</p>
    </div>
  );
}

function CopyEditor({
  initial,
  busy,
  note,
  onCancel,
  onSave,
}: {
  initial: Copy;
  busy: boolean;
  note?: string;
  onCancel: () => void;
  onSave: (copy: Copy) => void;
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
      </div>
    </div>
  );
}
