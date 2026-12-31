"use client";
/* eslint-disable no-restricted-syntax -- legacy admin form still uses raw/hidden inputs; migrate to synarava-cms in a dedicated PR */

import { createContext, use, useEffect, type ChangeEvent, type ReactNode } from "react";

import { BookOpen, Gem, Globe2, Image as ImageIcon, Languages, LayoutGrid, PanelTop, Search } from "lucide-react";

import type { CollectionFieldName } from "@/lib/admin/collection-form-validation";
import { AdminFieldError } from "@/components/admin/shared/admin-form-validation";
import { localeOfFirstError } from "@/components/admin/shared/admin-locale-panel";
import { ImageFileField } from "@/components/admin/shared/image-file-field";
import { AdminLocaleTabs, useAdminActiveLocale, type AdminLocaleTab, type AdminLocaleTabsProps } from "@/components/admin/shared/admin-locale-workspace";
import { adminLocaleFieldName } from "@/lib/i18n/admin-locale-fields";
import type { AdminTranslationLocale } from "@/lib/i18n/admin-translation-locales";
import type { CollectionDraft, CollectionLocaleDraft } from "@/components/admin/collections/collection-types";
import { DEFAULT_COLLECTION_STORY_TITLE } from "@/lib/collections/story-copy";
import {
  AdminCheckboxControl,
  AdminRichTextField,
  AdminSectionCard,
  AdminSelectField,
  AdminSerpPreview,
  AdminTextField,
} from "@/components/synarava-cms";
import { localePath } from "@/lib/i18n/routing";
import {
  resolveSerpDescription,
  resolveSerpTitle,
  seoDescriptionWarning,
  seoTitleWarning,
} from "@/lib/seo/serp-preview";

const SOURCE_LOCALE = "en";
const DEFAULT_TRANSLATION_LOCALES: AdminTranslationLocale[] = [{ code: "pt", label: "Português" }];

const EMPTY_TRANSLATION: CollectionLocaleDraft = {
  localizedHandle: "", name: "", subtitle: "", description: "", manifesto: "", searchSummary: "",
  ctaLabel: "", heroImageAlt: "",
  storyTitle: "", storyBody: "",
  symbolismLabel: "", symbolismTitle: "", symbolismBody: "", symbolismBody2: "",
  reviewed: false, syncStatus: "NOT_APPLICABLE", syncError: "",
};

type CollectionLocaleContextValue = {
  locale: string;
  selectLocale: (code: string) => void;
  tabs: AdminLocaleTab[];
  isEn: boolean;
  active: CollectionLocaleDraft | null;
  activeLabel: string;
};

const CollectionLocaleContext = createContext<CollectionLocaleContextValue | null>(null);

function useCollectionLocale() {
  const value = use(CollectionLocaleContext);
  if (!value) throw new Error("Collection fields must render inside CollectionLocaleProvider.");
  return value;
}

export function CollectionLocaleProvider({
  draft,
  translationLocales = DEFAULT_TRANSLATION_LOCALES,
  fieldErrors,
  recordId = "new",
  children,
}: {
  draft: CollectionDraft;
  translationLocales?: AdminTranslationLocale[];
  fieldErrors?: Partial<Record<CollectionFieldName, string>>;
  /** Scopes the remembered language tab to one record. */
  recordId?: string;
  children: ReactNode;
}) {
  const tabs: AdminLocaleTab[] = [{ code: SOURCE_LOCALE, label: "English" }, ...translationLocales];
  const [locale, selectLocale] = useAdminActiveLocale(`collection:${recordId}`, tabs);
  const isEn = locale === SOURCE_LOCALE;

  useEffect(() => {
    if (!fieldErrors) return;
    const forced = localeOfFirstError(fieldErrors, translationLocales.map((item) => item.code));
    if (forced) selectLocale(forced);
    // selectLocale identity changes with the tab list; errors are the signal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fieldErrors]);

  const active = isEn ? null : draft.translations[locale] ?? EMPTY_TRANSLATION;
  const activeLabel = tabs.find((tab) => tab.code === locale)?.label ?? locale;

  return (
    <CollectionLocaleContext.Provider
      value={{
        locale,
        selectLocale,
        tabs,
        isEn,
        active,
        activeLabel,
      }}
    >
      {children}
    </CollectionLocaleContext.Provider>
  );
}

export function CollectionLocaleTabs(
  props: Pick<AdminLocaleTabsProps, "progress" | "dirtyLocales" | "conflictLocales" | "conflictHint" | "trailing">,
) {
  const { locale, selectLocale, tabs } = useCollectionLocale();
  return <AdminLocaleTabs embedded active={locale} onSelect={selectLocale} locales={tabs} {...props} />;
}

/** Active locale context for conflict indicator counts (same slice rules as products). */
export function useCollectionLocaleConflictChrome() {
  const { locale, activeLabel, tabs } = useCollectionLocale();
  return { locale, activeLabel, tabs };
}

// One physical field per concept (Name, Subtitle, Collection summary, ...),
// not one copy per language: the field's *value* switches with the active
// locale tab, everything else about it (label, position, layout) stays put.
// The always-present hidden mirrors below carry every locale's real value on
// submit regardless of which tab is active. Adding a third language is a
// registry row (Task U1) — this JSX and the mirror list don't change.
function HiddenLocaleFields({ draft, translationLocales }: { draft: CollectionDraft; translationLocales: AdminTranslationLocale[] }) {
  const keys: Array<keyof CollectionLocaleDraft & keyof CollectionDraft> = [
    "name", "subtitle", "description", "manifesto", "searchSummary", "ctaLabel", "heroImageAlt",
    "storyTitle", "storyBody",
    "symbolismLabel", "symbolismTitle", "symbolismBody", "symbolismBody2",
  ];
  return (
    <div hidden>
      {keys.map((key) => (
        <input key={key} type="hidden" readOnly name={key} value={draft[key]} />
      ))}
      <input type="hidden" readOnly name="seoTitle" value={draft.seoTitle} />
      <input type="hidden" readOnly name="seoDescription" value={draft.seoDescription} />
      {translationLocales.flatMap(({ code }) => {
        const translation = draft.translations[code] ?? EMPTY_TRANSLATION;
        return [
          ...keys.map((key) => (
            <input
              key={adminLocaleFieldName(code, key, SOURCE_LOCALE)}
              type="hidden"
              readOnly
              name={adminLocaleFieldName(code, key, SOURCE_LOCALE)}
              value={translation[key]}
            />
          )),
          <input
            key={adminLocaleFieldName(code, "localizedHandle", SOURCE_LOCALE)}
            type="hidden"
            readOnly
            name={adminLocaleFieldName(code, "localizedHandle", SOURCE_LOCALE)}
            value={translation.localizedHandle}
          />,
          <input
            key={adminLocaleFieldName(code, "reviewed", SOURCE_LOCALE)}
            type="hidden"
            readOnly
            name={adminLocaleFieldName(code, "reviewed", SOURCE_LOCALE)}
            value={translation.reviewed ? "on" : ""}
          />,
        ];
      })}
    </div>
  );
}

type CopyKey = Exclude<keyof CollectionLocaleDraft & keyof CollectionDraft, "translations">;

export function CollectionFields({
  draft,
  onChange,
  onChangeTranslation,
  fieldErrors,
  onFieldEdit,
  onImageEdit,
  currentHeroImageUrl,
  currentHeroImageLabel,
  fileInputKey,
  translationLocales = DEFAULT_TRANSLATION_LOCALES,
}: {
  draft: CollectionDraft;
  onChange: <K extends keyof CollectionDraft>(key: K, value: CollectionDraft[K]) => void;
  onChangeTranslation: <K extends keyof CollectionLocaleDraft>(locale: string, key: K, value: CollectionLocaleDraft[K]) => void;
  fieldErrors?: Partial<Record<CollectionFieldName, string>>;
  /** Clears that field's error as soon as the operator edits it. */
  onFieldEdit?: (name: CollectionFieldName) => void;
  /** The photo lives in a file input, outside the draft: true while a new file or a removal waits for Save. */
  onImageEdit?: (changed: boolean) => void;
  currentHeroImageUrl?: string | null;
  currentHeroImageLabel?: string;
  fileInputKey?: string | number;
  /** Every non-English locale to render a tab for. Defaults to Portuguese only, matching every editor's behavior before the registry drove this. */
  translationLocales?: AdminTranslationLocale[];
}) {
  const { locale, isEn, active, activeLabel } = useCollectionLocale();

  /** Value and setter of one text for the open language. `required` is an English-only rule. */
  function copy(key: CopyKey, placeholder: string, required?: CollectionFieldName) {
    return {
      value: active ? active[key] : draft[key],
      placeholder: isEn ? placeholder : "Empty: visitors see the English text",
      onValue(value: string) {
        if (!isEn) return onChangeTranslation(locale, key, value);
        onChange(key, value);
        if (required) onFieldEdit?.(required);
      },
      ...(required
        ? { required: isEn, unitId: `field-${key}`, validationName: key, error: isEn ? fieldErrors?.[required] : undefined }
        : {}),
    };
  }

  function text(key: CopyKey, placeholder: string, required?: CollectionFieldName) {
    const { onValue, ...props } = copy(key, placeholder, required);
    return { ...props, onChange: (event: ChangeEvent<HTMLInputElement>) => onValue(event.target.value) };
  }

  function rich(key: CopyKey, placeholder: string, required?: CollectionFieldName) {
    const { onValue, ...props } = copy(key, placeholder, required);
    return { ...props, onChange: onValue, className: "adm-pe-wide" };
  }

  return (
    <div className="adm-pe-grid">
      <HiddenLocaleFields draft={draft} translationLocales={translationLocales} />

      <div className="adm-pe-main">
        <AdminSectionCard
          icon={LayoutGrid}
          title="Collection"
          owner="Shopify"
          help="Name, address and summary, as Shopify stores them. The summary shows on the collection card and at the top of its page. Save keeps changes here; Shopify changes only when you push."
        >
          <div className="adm-pe-fields">
            <AdminTextField label="Name" owner="Shopify" {...text("name", "Earth Rituals", "name")} />
            <div hidden={!isEn}>
              <AdminTextField
                label="Slug"
                owner="Shopify"
                name="slug"
                required
                unitId="field-slug"
                validationName="slug"
                help="The address of the page. Follows the name until you edit it. Keep it short and lowercase."
                value={draft.slug}
                onChange={(event) => {
                  onChange("slug", event.target.value);
                  onFieldEdit?.("slug");
                }}
                error={fieldErrors?.slug}
                placeholder="earth-rituals"
              />
            </div>
            {active ? (
              <AdminTextField
                label={`URL handle (${activeLabel})`}
                owner="Shopify"
                help="The address of the page in this language. Empty uses the English one."
                value={active.localizedHandle}
                onChange={(event) => onChangeTranslation(locale, "localizedHandle", event.target.value)}
                placeholder={draft.slug}
              />
            ) : null}
            <AdminRichTextField
              label="Summary"
              dialogLabel="Collection summary"
              owner="Shopify"
              {...rich("description", "Shown on the collection card and at the top of its page.", "description")}
            />
          </div>
        </AdminSectionCard>

        <AdminSectionCard
          icon={PanelTop}
          title="Top of the page"
          owner="Synarava"
          help="Everything around the summary at the top of the collection page."
        >
          <div className="adm-pe-fields">
            <AdminTextField label="Subtitle" owner="Synarava" {...text("subtitle", "A short line under the name")} />
            <AdminTextField
              label="Button text"
              owner="Synarava"
              unitId="field-ctaLabel"
              help="The main button under the summary. Empty uses the button text from the Collections page in this language."
              {...text("ctaLabel", "Shop products")}
              placeholder={isEn ? "Shop products" : "Empty: the usual button text"}
            />
            <AdminRichTextField
              label="Manifesto"
              owner="Synarava"
              {...rich("manifesto", "The large line on the collection page.", "manifesto")}
            />
          </div>
        </AdminSectionCard>

        <AdminSectionCard
          icon={BookOpen}
          title="Story"
          owner="Synarava"
          help="The first text block, beside the collection photo. It is not copied from the summary."
        >
          <div className="adm-pe-fields">
            <AdminTextField
              className="adm-pe-wide"
              label="Heading"
              owner="Synarava"
              {...text("storyTitle", DEFAULT_COLLECTION_STORY_TITLE)}
            />
            <AdminRichTextField
              label="Paragraph"
              dialogLabel="Story paragraph"
              owner="Synarava"
              {...rich("storyBody", "Leave empty to hide the paragraph.")}
            />
          </div>
        </AdminSectionCard>

        <AdminSectionCard
          icon={Gem}
          title="Symbolism"
          owner="Synarava"
          help="The second text block. It shows on the page only when all four fields are filled."
        >
          <div className="adm-pe-fields">
            <AdminTextField label="Label" owner="Synarava" {...text("symbolismLabel", "Symbolic Language")} />
            <AdminTextField label="Title" owner="Synarava" {...text("symbolismTitle", "Wood, Lava, Embroidery")} />
            <AdminRichTextField
              label="First paragraph"
              dialogLabel="Symbolism, first paragraph"
              owner="Synarava"
              {...rich("symbolismBody", "What the materials and forms mean.")}
            />
            <AdminRichTextField
              label="Second paragraph"
              dialogLabel="Symbolism, second paragraph"
              owner="Synarava"
              {...rich("symbolismBody2", "How the pieces are worn or combined.")}
            />
          </div>
        </AdminSectionCard>

        <AdminSectionCard
          icon={Search}
          title="Search"
          owner={isEn ? undefined : "Synarava"}
          help="SEO title and description are what Google shows. The search summary helps the search on our own site."
        >
          <div className="adm-pe-fields">
            {isEn ? (
              <>
                <AdminTextField
                  className="adm-pe-wide"
                  label="SEO title"
                  owner="Shopify"
                  value={draft.seoTitle}
                  warning={seoTitleWarning(draft.seoTitle)}
                  onChange={(event) => onChange("seoTitle", event.target.value)}
                  placeholder="Empty: the collection name"
                />
                <AdminRichTextField
                  className="adm-pe-wide"
                  label="SEO description"
                  owner="Shopify"
                  value={draft.seoDescription}
                  warning={seoDescriptionWarning(draft.seoDescription)}
                  onChange={(value) => onChange("seoDescription", value)}
                  placeholder="Empty: the search summary"
                />
              </>
            ) : null}
            <AdminRichTextField
              label="Search summary"
              owner="Synarava"
              {...rich("searchSummary", "One or two sentences about what is inside.", "searchSummary")}
            />
          </div>
          {isEn ? (
            <AdminSerpPreview
              headerless
              title={resolveSerpTitle(draft.seoTitle, draft.name)}
              description={resolveSerpDescription(draft.seoDescription, draft.searchSummary, draft.description)}
              path={localePath("en", `/collections/${draft.slug.trim() || "slug"}`)}
            />
          ) : null}
        </AdminSectionCard>
      </div>

      <div className="adm-pe-side">
        {active ? (
          <AdminSectionCard icon={Languages} title="Translation">
            <AdminCheckboxControl
              checked={active.reviewed}
              onChange={(event) => onChangeTranslation(locale, "reviewed", event.target.checked)}
              label={`${activeLabel} translation reviewed`}
            />
            <p className="adm-glass__caption">
              Empty fields show the English text. Publishing never waits for a translation.
            </p>
            <p className="adm-glass__caption">
              Shopify: {active.syncStatus === "NOT_APPLICABLE" ? "local only" : active.syncStatus.toLowerCase()}
            </p>
            {active.syncError ? <p className="text-xs text-[var(--adm-danger)]">{active.syncError}</p> : null}
          </AdminSectionCard>
        ) : null}

        <AdminSectionCard icon={ImageIcon} title="Main photo" owner="Synarava">
          {/* Tall media: the error stays in the flow under the photo, not in the one-line field band. */}
          <div
            id="field-heroImageUrl"
            data-component="CollectionHeroField"
            data-validation-for="heroImageFile"
            className="grid gap-2"
          >
            <ImageFileField
              key={fileInputKey}
              name="heroImageFile"
              aria-invalid={Boolean(fieldErrors?.heroImageFile)}
              currentImageUrl={currentHeroImageUrl}
              currentImageAlt={currentHeroImageLabel ?? "Collection photo"}
              currentImageLabel="Main photo"
              previewAspect="photo"
              removeFieldName="removeHeroImage"
              onFileChange={(file) => {
                if (file && file.size > 0) onFieldEdit?.("heroImageFile");
                onImageEdit?.(Boolean(file));
              }}
              onRemoveChange={(removing) => {
                if (!removing && currentHeroImageUrl) onFieldEdit?.("heroImageFile");
                onImageEdit?.(removing);
              }}
            />
            <AdminFieldError message={fieldErrors?.heroImageFile} />
          </div>
          <AdminTextField
            label="Photo description"
            owner="Synarava"
            unitId="field-heroImageAlt"
            validationName="heroImageAlt"
            help="Read aloud to people who cannot see the photo. Empty uses the English description, then the collection name."
            {...text("heroImageAlt", "e.g. Freshwater pearls on linen")}
            placeholder={isEn ? "e.g. Freshwater pearls on linen" : "Empty: the English description"}
          />
        </AdminSectionCard>

        <AdminSectionCard icon={Globe2} title="Publishing" owner="Synarava">
          <AdminSelectField
            label="Site state"
            owner="Synarava"
            name="workflowState"
            required
            unitId="field-workflowState"
            validationName="workflowState"
            help="Draft hides the collection and moves its live products to Draft on our site; Shopify is not changed. Published shows the collection but does not publish its products."
            value={draft.workflowState}
            onChange={(event) => {
              onChange("workflowState", event.target.value as CollectionDraft["workflowState"]);
              onFieldEdit?.("workflowState");
            }}
            error={fieldErrors?.workflowState}
          >
            <option value="DRAFT">Draft — hidden</option>
            <option value="PUBLISHED">Published — visible</option>
          </AdminSelectField>
          <AdminTextField
            label="Accent code"
            owner="Synarava"
            name="code"
            required
            unitId="field-code"
            validationName="code"
            help="Short code shown on the site next to the collection."
            value={draft.code}
            onChange={(event) => {
              onChange("code", event.target.value);
              onFieldEdit?.("code");
            }}
            error={fieldErrors?.code}
            placeholder="COL-01"
          />
        </AdminSectionCard>
      </div>
    </div>
  );
}
