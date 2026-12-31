"use client";
/* eslint-disable no-restricted-syntax -- legacy admin form still uses raw/hidden inputs; migrate to synarava-cms in a dedicated PR */

import { useRef, useState, useTransition } from "react";
import { FileText, Globe, PanelTop, Quote, Type } from "lucide-react";

import {
  autosavePageDraftAction,
  savePageAction,
  type PageActionState,
  type SavedPagePayload,
} from "@/app/admin/actions/pages";
import { useAdminToast } from "@/components/admin/shared/admin-toast";
import { useDraftAutosave } from "@/components/admin/shared/use-draft-autosave";
import { AdminLocaleTabs, useAdminActiveLocale, type AdminLocaleTab } from "@/components/admin/shared/admin-locale-workspace";
import {
  AdminButton,
  AdminEditorShell,
  AdminHrefField,
  AdminRichTextField,
  AdminSectionCard,
  AdminSelectField,
  AdminTextField,
} from "@/components/synarava-cms";
import { adminLocaleFieldName } from "@/lib/i18n/admin-locale-fields";
import type { AdminTranslationLocale } from "@/lib/i18n/admin-translation-locales";

const SOURCE_LOCALE = "en";
const DEFAULT_TRANSLATION_LOCALES: AdminTranslationLocale[] = [{ code: "pt", label: "Português" }];

export function CreatePageForm({
  onCreated,
  translationLocales = DEFAULT_TRANSLATION_LOCALES,
}: {
  onCreated: (page: SavedPagePayload) => void;
  /** Every non-English locale to render a section for. Defaults to Portuguese only, matching every editor's behavior before the registry drove this. */
  translationLocales?: AdminTranslationLocale[];
}) {
  const [state, setState] = useState<PageActionState>({});
  const [isPending, startTransition] = useTransition();
  const [draftId, setDraftId] = useState("");
  const [title, setTitle] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const { pushToast } = useAdminToast();
  const tabs: AdminLocaleTab[] = [{ code: SOURCE_LOCALE, label: "English" }, ...translationLocales];
  const [activeLocale, selectLocale] = useAdminActiveLocale("page:new", tabs);

  useDraftAutosave({
    formRef,
    saveDraft: autosavePageDraftAction,
    onError: () => pushToast({ message: "Draft could not be saved. Please try again.", tone: "error" }),
    recordIdField: "pageId",
    onSaved: (result) => {
      if (result.recordId) setDraftId(result.recordId);
      if (result.error) pushToast({ message: result.error, tone: "error" });
    },
  });

  function formAction(formData: FormData) {
    startTransition(async () => {
      const result = await savePageAction(formData);
      setState(result);
      if (result.error) pushToast({ message: result.error, tone: "error" });
      if (result.success) pushToast({ message: result.success, tone: "success" });
      if (result.page) {
        onCreated(result.page);
        formRef.current?.reset();
      }
    });
  }

  return (
    <form data-component="CreatePageForm" ref={formRef} action={formAction} className="grid gap-4 adm-glass adm-pe">
      <input type="hidden" name="pageId" value={draftId} />

      <AdminEditorShell
        backHref="/admin/pages"
        backLabel="Back to pages"
        noun="page"
        name={title.trim() || "Untitled page"}
        icon="pageFileText"
        workflowState="PUBLISHED"
        pending={isPending}
        onSave={() => formRef.current?.requestSubmit()}
        error={state.error}
        saveControl={
          <AdminButton type="submit" variant="primary" busy={isPending} aria-label="Create page">
            Create page
          </AdminButton>
        }
        locales={
          <AdminLocaleTabs
            embedded
            active={activeLocale}
            onSelect={selectLocale}
            locales={tabs}
          />
        }
      >
        <div className="adm-pe-grid">
          <div className="adm-pe-main">
            <AdminSectionCard icon={PanelTop} title="Page header" collapsible defaultOpen>
              <div className="grid gap-4">
                <div hidden={activeLocale !== SOURCE_LOCALE}>
                  <AdminTextField
                    label="Title"
                    name="title"
                    placeholder="Lookbook"
                    onChange={(event) => setTitle(event.target.value)}
                  />
                </div>
                <AdminTextField label="Slug" name="slug" placeholder="lookbook" />
                <div hidden={activeLocale !== SOURCE_LOCALE}>
                  <AdminTextField label="Eyebrow" name="eyebrow" placeholder="Editorial note" />
                </div>
                <div hidden={activeLocale !== SOURCE_LOCALE}>
                  <AdminRichTextField
                    label="Excerpt"
                    name="excerpt"
                    placeholder="Short summary for the page intro and metadata."
                  />
                </div>
              </div>
            </AdminSectionCard>

            <AdminSectionCard icon={FileText} title="Text" collapsible defaultOpen>
              <div hidden={activeLocale !== SOURCE_LOCALE}>
                <AdminRichTextField
                  label="Body"
                  name="body"
                  placeholder="Main editorial body copy."
                />
              </div>
              <div hidden={activeLocale !== SOURCE_LOCALE}>
                <AdminRichTextField
                  label="Quote"
                  name="quote"
                  placeholder="Optional quote or highlighted statement."
                />
              </div>
            </AdminSectionCard>

            <AdminSectionCard icon={Type} title="Side block" collapsible defaultOpen>
              <div className="grid gap-4">
                <div hidden={activeLocale !== SOURCE_LOCALE}>
                  <AdminTextField label="Secondary title" name="secondaryTitle" placeholder="Further reading" />
                </div>
                <div hidden={activeLocale !== SOURCE_LOCALE}>
                  <AdminRichTextField
                    label="Secondary body"
                    name="secondaryBody"
                    placeholder="Optional follow-up copy block."
                  />
                </div>
                <div hidden={activeLocale !== SOURCE_LOCALE}>
                  <AdminTextField label="CTA label" name="ctaLabel" placeholder="Shop all products" />
                </div>
                <AdminHrefField
                  label="CTA href"
                  name="ctaHref"
                  locale={activeLocale}
                  placeholder="/products/…"
                />
              </div>
            </AdminSectionCard>

            {translationLocales.map(({ code, label }) => {
              const fieldName = (key: string) => adminLocaleFieldName(code, key, SOURCE_LOCALE);
              return (
                <div key={code} hidden={activeLocale !== code}>
                  <AdminSectionCard icon={Quote} title={`${label} page copy`}>
                    <p className="adm-glass__caption">Optional. Empty fields use the English source.</p>
                    <div className="grid gap-4">
                      <AdminTextField label={`Title (${code.toUpperCase()})`} name={fieldName("title")} />
                      <AdminTextField label={`URL handle (${code.toUpperCase()}, optional)`} name={fieldName("handle")} placeholder="diario" />
                      <AdminTextField label={`Eyebrow (${code.toUpperCase()})`} name={fieldName("eyebrow")} />
                      <AdminRichTextField label={`Excerpt (${code.toUpperCase()})`} name={fieldName("excerpt")} />
                      <AdminRichTextField label={`Body (${code.toUpperCase()})`} name={fieldName("body")} />
                      <AdminTextField label={`CTA label (${code.toUpperCase()})`} name={fieldName("ctaLabel")} />
                      <AdminRichTextField label={`Quote (${code.toUpperCase()})`} name={fieldName("quote")} />
                      <AdminTextField label={`Secondary title (${code.toUpperCase()})`} name={fieldName("secondaryTitle")} />
                      <AdminRichTextField label={`Secondary body (${code.toUpperCase()})`} name={fieldName("secondaryBody")} />
                    </div>
                  </AdminSectionCard>
                </div>
              );
            })}
          </div>
          <div className="adm-pe-side">
            <AdminSectionCard icon={Globe} title="Publishing">
              <AdminSelectField label="Publishing state" name="workflowState" defaultValue="PUBLISHED">
                <option value="DRAFT">Draft - hidden</option>
                <option value="PUBLISHED">Published - visible</option>
              </AdminSelectField>
            </AdminSectionCard>
          </div>
        </div>
      </AdminEditorShell>
    </form>
  );
}
