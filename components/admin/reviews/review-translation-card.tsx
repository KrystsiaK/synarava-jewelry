"use client";

import { useState, useTransition } from "react";
import { Sparkles } from "lucide-react";

import {
  changeProductReviewLocaleAction,
  generateProductReviewTranslationAction,
  saveProductReviewOriginalAction,
  saveProductReviewTranslationAction,
  type AdminReviewsActionState,
} from "@/app/admin/actions/reviews";
import {
  AdminLocaleTabs,
  useAdminActiveLocale,
  type AdminLocaleTab,
} from "@/components/admin/shared/admin-locale-workspace";
import { useAdminToast } from "@/components/admin/shared/admin-toast";
import {
  AdminAlert,
  AdminButton,
  AdminLongTextField,
  AdminPanel,
  AdminReadonlyField,
  AdminSelectField,
  AdminTextField,
} from "@/components/synarava-cms";
import type { AdminReviewListItem } from "@/lib/reviews/queries";
import {
  isReviewTranslationFilled,
  missingReviewTranslationLocales,
  reviewLanguageLabel,
  reviewOriginalLanguages,
} from "@/lib/reviews/translations";

type DraftByLocale = Record<string, { title: string; body: string }>;

function draftsFromItem(item: AdminReviewListItem): DraftByLocale {
  const drafts: DraftByLocale = {
    [item.locale.toLowerCase()]: { title: item.title, body: item.body },
  };
  for (const row of item.translations) {
    drafts[row.locale.toLowerCase()] = { title: row.title, body: row.body };
  }
  return drafts;
}

export function ReviewTranslationCard({
  item,
  localeTabs: siteTabs,
  requiredTranslationLocales,
  onItemChange,
}: {
  item: AdminReviewListItem;
  localeTabs: AdminLocaleTab[];
  /** Published locales only — same publish gate as the server. */
  requiredTranslationLocales: readonly string[];
  onItemChange: (next: AdminReviewListItem) => void;
}) {
  const { pushToast } = useAdminToast();
  const originalLocale = item.locale.toLowerCase();
  // The buyer may write in a language the site does not have: it still needs a tab.
  const localeTabs = siteTabs.some((tab) => tab.code.toLowerCase() === originalLocale)
    ? siteTabs
    : [...siteTabs, { code: originalLocale, label: reviewLanguageLabel(originalLocale) }];
  const [activeLocale, selectLocale] = useAdminActiveLocale(
    `review:${item.id}`,
    localeTabs,
  );
  const [editingOriginal, setEditingOriginal] = useState(false);
  const nextEpoch = `${item.id}:${item.locale}:${item.title}:${item.body}:${item.translations
    .map((row) => `${row.locale}:${row.title}:${row.body}`)
    .join("|")}`;
  const [draftEpoch, setDraftEpoch] = useState(nextEpoch);
  const [drafts, setDrafts] = useState(() => draftsFromItem(item));
  const [actionState, setActionState] = useState<AdminReviewsActionState>({});
  const [isPending, startTransition] = useTransition();

  if (draftEpoch !== nextEpoch) {
    setDraftEpoch(nextEpoch);
    setDrafts(draftsFromItem(item));
  }

  const isOriginal = activeLocale.toLowerCase() === item.locale.toLowerCase();
  const activeKey = activeLocale.toLowerCase();
  const activeDraft = drafts[activeKey] ?? { title: "", body: "" };

  const missing = missingReviewTranslationLocales(
    { locale: item.locale, title: item.title, body: item.body },
    item.translations,
    requiredTranslationLocales,
  );

  function patchDraft(patch: Partial<{ title: string; body: string }>) {
    setDrafts((current) => ({
      ...current,
      [activeKey]: { ...activeDraft, ...patch },
    }));
  }

  function saveOriginal() {
    startTransition(async () => {
      const formData = new FormData();
      formData.set("id", item.id);
      formData.set("title", activeDraft.title);
      formData.set("body", activeDraft.body);
      const result = await saveProductReviewOriginalAction(formData);
      setActionState(result);
      if (result.error) pushToast({ message: result.error, tone: "error" });
      if (result.success) {
        pushToast({ message: result.success, tone: "success" });
        onItemChange({
          ...item,
          title: activeDraft.title,
          body: activeDraft.body,
          translations: [],
        });
        setEditingOriginal(false);
      }
    });
  }

  function changeOriginalLocale(locale: string) {
    startTransition(async () => {
      const result = await changeProductReviewLocaleAction(item.id, locale);
      setActionState(result);
      if (result.error) pushToast({ message: result.error, tone: "error" });
      if (result.translations) {
        if (result.success) pushToast({ message: result.success, tone: "success" });
        onItemChange({ ...item, locale, translations: result.translations });
        setEditingOriginal(false);
        selectLocale(siteTabs.find((tab) => tab.code.toLowerCase() === locale)?.code ?? locale);
      }
    });
  }

  function saveTranslation() {
    startTransition(async () => {
      const formData = new FormData();
      formData.set("reviewId", item.id);
      formData.set("locale", activeLocale);
      formData.set("title", activeDraft.title);
      formData.set("body", activeDraft.body);
      const result = await saveProductReviewTranslationAction(formData);
      setActionState(result);
      if (result.error) pushToast({ message: result.error, tone: "error" });
      if (result.success) {
        pushToast({ message: result.success, tone: "success" });
        const nextRow = {
          locale: activeKey,
          title: activeDraft.title,
          body: activeDraft.body,
        };
        const without = item.translations.filter(
          (row) => row.locale.toLowerCase() !== nextRow.locale,
        );
        onItemChange({ ...item, translations: [...without, nextRow] });
      }
    });
  }

  function runGenerate() {
    startTransition(async () => {
      const result = await generateProductReviewTranslationAction(item.id, activeLocale);
      if (result.error) {
        setActionState({ error: result.error });
        pushToast({ message: result.error, tone: "error" });
        return;
      }
      patchDraft({
        title: result.title ?? "",
        body: result.body ?? "",
      });
      setActionState({ success: result.success });
      if (result.success) pushToast({ message: result.success, tone: "success" });
    });
  }

  const dirtyLocales = localeTabs
    .map((tab) => tab.code)
    .filter((code) => {
      if (code.toLowerCase() === item.locale.toLowerCase()) return false;
      const row = item.translations.find((t) => t.locale.toLowerCase() === code.toLowerCase());
      return !row || !isReviewTranslationFilled(row);
    });

  return (
    <AdminPanel.Root data-component="ReviewTranslationCard" className="mt-3">
      <AdminPanel.Header className="adm-panel__header--ruled">
        <AdminLocaleTabs
          embedded
          active={activeLocale}
          onSelect={selectLocale}
          locales={localeTabs}
          dirtyLocales={dirtyLocales}
        />
      </AdminPanel.Header>
      <AdminPanel.Body>
        <div className="adm-inset-x grid gap-3 py-4">
          <AdminAlert message={actionState.error} />
          <div className="max-w-xs">
            <AdminSelectField
              label="Original is written in"
              value={originalLocale}
              disabled={isPending}
              onChange={(event) => changeOriginalLocale(event.target.value)}
            >
              {reviewOriginalLanguages([...siteTabs.map((tab) => tab.code), originalLocale]).map(
                (code) => (
                  <option key={code} value={code}>
                    {reviewLanguageLabel(code)}
                  </option>
                ),
              )}
            </AdminSelectField>
          </div>
          {missing.length > 0 ? (
            <p className="text-xs" style={{ color: "var(--adm-muted)" }}>
              Publish needs translations: {missing.map((code) => code.toUpperCase()).join(", ")}.
            </p>
          ) : (
            <p className="text-xs" style={{ color: "var(--adm-muted)" }}>
              All site locales are filled — ready to publish.
            </p>
          )}

          {isOriginal ? (
            editingOriginal ? (
              <>
                <AdminTextField
                  label="Title (original)"
                  value={activeDraft.title}
                  onChange={(event) => patchDraft({ title: event.target.value })}
                />
                <AdminLongTextField
                  label="Body (original)"
                  value={activeDraft.body}
                  onChange={(value) => patchDraft({ body: value })}
                  rows={5}
                />
                <p className="text-xs" style={{ color: "var(--adm-muted)" }}>
                  Saving the original clears every prepared translation.
                </p>
                <div className="flex flex-wrap gap-2">
                  <AdminButton
                    variant="secondary"
                    disabled={isPending}
                    onClick={() => setEditingOriginal(false)}
                  >
                    Cancel
                  </AdminButton>
                  <AdminButton disabled={isPending} onClick={saveOriginal}>
                    Save original
                  </AdminButton>
                </div>
              </>
            ) : (
              <>
                <AdminReadonlyField label="Title (original)" value={item.title || "—"} />
                <AdminReadonlyField label="Body (original)" value={item.body || "—"} />
                <AdminButton
                  variant="secondary"
                  disabled={isPending}
                  onClick={() => setEditingOriginal(true)}
                >
                  Edit original
                </AdminButton>
              </>
            )
          ) : (
            <>
              <AdminTextField
                label={`Title (${activeLocale.toUpperCase()})`}
                value={activeDraft.title}
                onChange={(event) => patchDraft({ title: event.target.value })}
              />
              <AdminLongTextField
                label={`Body (${activeLocale.toUpperCase()})`}
                value={activeDraft.body}
                onChange={(value) => patchDraft({ body: value })}
                rows={5}
              />
              <div className="flex flex-wrap gap-2">
                <AdminButton
                  variant="secondary"
                  disabled={isPending}
                  onClick={runGenerate}
                  className="inline-flex items-center gap-1.5"
                >
                  <Sparkles className="size-3.5" aria-hidden="true" />
                  Generate
                </AdminButton>
                <AdminButton disabled={isPending} onClick={saveTranslation}>
                  Save translation
                </AdminButton>
              </div>
            </>
          )}
        </div>
      </AdminPanel.Body>
    </AdminPanel.Root>
  );
}
