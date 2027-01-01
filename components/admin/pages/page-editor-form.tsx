"use client";
/* eslint-disable no-restricted-syntax -- legacy admin form still uses raw/hidden inputs; migrate to synarava-cms in a dedicated PR */

import { useEffect, useRef, useState, useTransition, type KeyboardEvent, type PointerEvent } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { FileText, Globe, Image as ImageIcon, Languages, PanelTop, Quote, Search, Type } from "lucide-react";
import { stripVideoFiles, uploadSiteVideo } from "@/components/admin/shared/upload-site-video";

import {
  savePageAction,
  type PageActionState,
  type SavedPagePayload,
} from "@/app/admin/actions/pages";
import { AdminConfirmModal } from "@/components/admin/shared/admin-confirm-modal";
import { AdminErrorState } from "@/components/admin/shared/admin-error-state";
import { useAdminFormValidation } from "@/components/admin/shared/admin-form-validation";
import { useAdminToast } from "@/components/admin/shared/admin-toast";
import { pageFallbackIcon, pageListTitle, pageStatusLabel } from "@/components/admin/pages/page-helpers";
import { AdminLocaleTabs, useAdminActiveLocale, type AdminLocaleTab } from "@/components/admin/shared/admin-locale-workspace";
import { ImageFileField } from "@/components/admin/shared/image-file-field";
import { PageDocumentSections } from "@/components/admin/pages/page-document-sections";
import { dirtyPageLocales, snapshotPageForm } from "@/components/admin/pages/page-form-snapshot";
import { useSyncedState } from "@/components/admin/shared/use-synced-state";
import { useUnsavedLeaveGuard } from "@/components/admin/products/use-unsaved-leave-guard";
import {
  AdminEditorShell,
  AdminHelp,
  AdminHrefField,
  AdminRichTextField,
  AdminButton,
  AdminMediaField,
  AdminSectionCard,
  AdminSelectField,
  AdminSerpPreview,
  AdminTextField,
} from "@/components/synarava-cms";
import { pageLocaleReadiness } from "@/lib/pages/localization";
import { formatAdminDateTime } from "@/lib/format/admin-date";
import type { CatalogConflictSignals } from "@/lib/shopify/catalog-conflict-signals";
import { productConflictCount } from "@/components/admin/products/product-list-signals";
import { localePath } from "@/lib/i18n/routing";
import {
  resolveSerpDescription,
  resolveSerpTitle,
  seoDescriptionWarning,
  seoTitleWarning,
} from "@/lib/seo/serp-preview";
import { isValidOptionalEmail, OPTIONAL_EMAIL_ERROR } from "@/lib/admin/optional-email";
import {
  takePageEditorDraftSnapshot,
  writePageEditorDraftSnapshot,
} from "@/lib/admin/page-editor-draft-snapshot";
import { isStaleDeploymentError } from "@/lib/admin/stale-deployment";
import { getAdminScrollRoot } from "@/lib/admin/preserve-scroll";
import { adminLocaleFieldName } from "@/lib/i18n/admin-locale-fields";
import type { AdminTranslationLocale } from "@/lib/i18n/admin-translation-locales";
import type { EditablePageContent, EditablePageCopy } from "@/components/admin/pages/page-types";
import { HomePageEditorSections, INITIAL_HOME_SECTION_OPEN, type HomeArchiveCollectionOption, type HomeEditProductOption, type HomePageEditorSectionsProps, type HomeSectionCardKey, type MaterialDraft } from "@/components/admin/pages/home-page-editor-sections";
import { CollectionsPageEditorSections } from "@/components/admin/pages/collections-page-editor-sections";
import { ShopPageEditorSections } from "@/components/admin/pages/shop-page-editor-sections";
import { SHOP_PAGE_COPY_KEYS, shopPageCopyFromRecord, type ShopPageCopyKey } from "@/lib/content/shop-page-copy";
import {
  isLegalDocumentSlug,
  isServicePageSlug,
  shippedLegalEntries,
  shippedServiceEntries,
} from "@/lib/content/document-section-defaults";
import {
  seedLegalSectionEntries,
  uniqueLegalSectionId,
  type LegalSectionEntry,
} from "@/lib/content/legal-sections";
import { SERVICE_SECTIONS, type ServicePageSlug } from "@/lib/content/service-page-defaults";
import { isBuiltInPage } from "@/lib/content/built-in-pages";
import { resolveHomeSectionVisibility } from "@/lib/content/home-sections";
import { DEFAULT_HOME_EDIT_PRODUCT_TITLES } from "@/lib/content/home-edit-section";
import {
  MAX_HOME_LEXICON_MATERIALS,
  MIN_HOME_LEXICON_MATERIALS,
} from "@/lib/content/home-lexicon-section";

export type { HomeArchiveCollectionOption, HomeEditProductOption } from "@/components/admin/pages/home-page-editor-sections";

const SERVICE_PAGE_SLUGS = Object.keys(SERVICE_SECTIONS) as ServicePageSlug[];
const SOURCE_LOCALE = "en";
const DEFAULT_TRANSLATION_LOCALES: AdminTranslationLocale[] = [{ code: "pt", label: "Português" }];

// One physical field per concept (Title, Body, Edit title, ...),
// not one copy per language: the field's *value* switches with the active
// locale tab, everything else about it (label, position, layout) stays put.
// Adding a third/fourth language later means adding a locale to this draft
// and to AdminLocaleTabs' locale list — it does not mean touching this JSX
// again. See docs/history/2026-09-en-pt-translation-plan.md and the 2026-09-19 conversation that asked for
// this instead of a duplicated-per-locale layout.
type PageLocaleDraft = {
  title: string;
  eyebrow: string;
  excerpt: string;
  seoTitle: string;
  seoDescription: string;
  body: string;
  ctaLabel: string;
  heroImageAlt: string;
  calloutEyebrow: string;
  calloutHeading: string;
  calloutCtaHref: string;
  heroOpeningLabel: string;
  heroCountLabel: string;
  heroQualifier: string;
  detailShopLabel: string;
  detailCollectionsLabel: string;
  detailScrollLabel: string;
  detailManifestoEyebrow: string;
  detailManifestoGhost: string;
  detailStoryEyebrow: string;
  detailAccentCodeLabel: string;
  detailTeaserEyebrow: string;
  detailTeaserHeading: string;
  detailTeaserShopLabel: string;
  detailCatalogEyebrow: string;
  detailCatalogHeading: string;
  quote: string;
  secondaryTitle: string;
  secondaryBody: string;
  archiveSectionLabel: string;
  editSectionEyebrow: string;
  editSectionTitle: string;
  editSectionBody: string;
  editSectionViewAllLabel: string;
  materialSectionEyebrow: string;
  materialSectionTitle: string;
  materialSectionNoteLabel: string;
  materials: MaterialDraft[];
  manifestoSectionLabel: string;
  manifestoSectionAttribution: string;
  finalCtaLabel: string;
  finalSecondaryCtaLabel: string;
  finalSecondaryCtaHref: string;
  finalFooterTitle: string;
  finalContactLabel: string;
  legalIntro: string;
  legalLastUpdatedLabel: string;
  legalSections: DocumentSectionDraft[];
  serviceSections: DocumentSectionDraft[];
} & Record<ShopPageCopyKey, string>;

type DocumentSectionDraft = LegalSectionEntry & { panelOpen: boolean };

const MAX_DOCUMENT_SECTIONS = 40;
let documentSectionIdCounter = 0;

function emptyDocumentSection(overrides?: Partial<DocumentSectionDraft>): DocumentSectionDraft {
  documentSectionIdCounter += 1;
  return {
    id: `section-${documentSectionIdCounter}`,
    label: "",
    title: "",
    body: "",
    panelOpen: false,
    ...overrides,
  };
}

function documentSectionsFromCopy(
  content: unknown,
  shipped: LegalSectionEntry[],
): DocumentSectionDraft[] {
  return seedLegalSectionEntries(content, shipped).map((entry) => ({
    ...entry,
    panelOpen: false,
  }));
}

function alignDocumentSectionsToEnglish(
  english: DocumentSectionDraft[],
  localized: DocumentSectionDraft[],
  shipped: LegalSectionEntry[],
): DocumentSectionDraft[] {
  const byId = new Map(localized.map((section) => [section.id, section]));
  const shippedById = new Map(shipped.map((section) => [section.id, section]));
  return english.map((enSection) => {
    const existing = byId.get(enSection.id);
    const fallback = shippedById.get(enSection.id);
    return existing
      ? { ...existing, id: enSection.id, panelOpen: enSection.panelOpen }
      : emptyDocumentSection({
          id: enSection.id,
          label: fallback?.label ?? enSection.label,
          title: fallback?.title ?? "",
          body: fallback?.body ?? "",
          panelOpen: enSection.panelOpen,
        });
  });
}

let materialIdCounter = 0;
function nextMaterialId() {
  materialIdCounter += 1;
  return `material-${materialIdCounter}`;
}

function emptyMaterial(overrides?: Partial<MaterialDraft>): MaterialDraft {
  return {
    id: nextMaterialId(),
    name: "",
    category: "",
    description: "",
    properties: "",
    image: "",
    imageAlt: "",
    panelOpen: false,
    ...overrides,
  };
}

function materialsFromCopy(copy: EditablePageCopy, sharedImages?: EditablePageCopy): MaterialDraft[] {
  const source = copy.materialLexicon ?? [];
  const images = sharedImages?.materialLexicon ?? source;
  const count = Math.min(
    MAX_HOME_LEXICON_MATERIALS,
    Math.max(MIN_HOME_LEXICON_MATERIALS, source.length, images.length),
  );
  return Array.from({ length: count }, (_, index) => {
    const text = source[index];
    const image = images[index]?.image ?? text?.image ?? "";
    return emptyMaterial({
      name: text?.name ?? "",
      category: text?.category ?? "",
      description: text?.description ?? "",
      properties: text?.properties ?? "",
      imageAlt: text?.imageAlt ?? "",
      image: typeof image === "string" ? image : "",
    });
  });
}

function draftFromCopy(
  copy: EditablePageCopy,
  sharedImages?: EditablePageCopy,
  options?: {
    legalShipped?: LegalSectionEntry[];
    serviceShipped?: LegalSectionEntry[];
  },
): PageLocaleDraft {
  return {
    title: copy.title ?? "",
    eyebrow: copy.eyebrow ?? "",
    excerpt: copy.excerpt ?? "",
    seoTitle: copy.seoTitle ?? "",
    seoDescription: copy.seoDescription ?? "",
    body: copy.body ?? "",
    ctaLabel: copy.ctaLabel ?? "",
    heroImageAlt: copy.heroImageAlt ?? "",
    calloutEyebrow: copy.calloutEyebrow ?? "",
    calloutHeading: copy.calloutHeading ?? "",
    calloutCtaHref: copy.calloutCtaHref ?? "",
    heroOpeningLabel: copy.heroOpeningLabel ?? "",
    heroCountLabel: copy.heroCountLabel ?? "",
    heroQualifier: copy.heroQualifier ?? "",
    detailShopLabel: copy.detailShopLabel ?? "",
    detailCollectionsLabel: copy.detailCollectionsLabel ?? "",
    detailScrollLabel: copy.detailScrollLabel ?? "",
    detailManifestoEyebrow: copy.detailManifestoEyebrow ?? "",
    detailManifestoGhost: copy.detailManifestoGhost ?? "",
    detailStoryEyebrow: copy.detailStoryEyebrow ?? "",
    detailAccentCodeLabel: copy.detailAccentCodeLabel ?? "",
    detailTeaserEyebrow: copy.detailTeaserEyebrow ?? "",
    detailTeaserHeading: copy.detailTeaserHeading ?? "",
    detailTeaserShopLabel: copy.detailTeaserShopLabel ?? "",
    detailCatalogEyebrow: copy.detailCatalogEyebrow ?? "",
    detailCatalogHeading: copy.detailCatalogHeading ?? "",
    quote: copy.quote ?? "",
    secondaryTitle: copy.secondaryTitle ?? "",
    secondaryBody: copy.secondaryBody ?? "",
    archiveSectionLabel: copy.archiveSectionLabel ?? "",
    editSectionEyebrow: copy.editSectionEyebrow ?? "",
    editSectionTitle: copy.editSectionTitle ?? "",
    editSectionBody: copy.editSectionBody ?? "",
    editSectionViewAllLabel: copy.editSectionViewAllLabel ?? "",
    materialSectionEyebrow: copy.materialSectionEyebrow ?? "",
    materialSectionTitle: copy.materialSectionTitle ?? "",
    materialSectionNoteLabel: copy.materialSectionNoteLabel ?? "",
    materials: materialsFromCopy(copy, sharedImages),
    manifestoSectionLabel: copy.manifestoSectionLabel ?? "",
    manifestoSectionAttribution: copy.manifestoSectionAttribution ?? "",
    finalCtaLabel: copy.finalCtaLabel ?? "",
    finalSecondaryCtaLabel: copy.finalSecondaryCtaLabel ?? "",
    finalSecondaryCtaHref: copy.finalSecondaryCtaHref ?? "",
    finalFooterTitle: copy.finalFooterTitle ?? "",
    finalContactLabel: copy.finalContactLabel ?? "",
    legalIntro: copy.legalIntro ?? "",
    legalLastUpdatedLabel: copy.legalLastUpdatedLabel ?? "",
    legalSections: documentSectionsFromCopy(copy.legalSections, options?.legalShipped ?? []),
    serviceSections: documentSectionsFromCopy(copy.serviceSections, options?.serviceShipped ?? []),
    ...shopPageCopyFromRecord(copy),
  };
}

function HiddenLocaleFields({
  draftByLocale,
}: {
  draftByLocale: Record<string, PageLocaleDraft>;
}) {
  return (
    <div hidden>
      {Object.keys(draftByLocale).flatMap((locale) => {
        const draft = draftByLocale[locale];
        const name = (key: string) => adminLocaleFieldName(locale, key, SOURCE_LOCALE);
        const field = (key: string, value: string) => <input key={name(key)} type="hidden" name={name(key)} value={value} readOnly />;
        const sectionFields = (kind: "legal" | "service", sections: DocumentSectionDraft[]) =>
          sections.flatMap((section) => [
            field(`${kind}:${section.id}:label`, section.label),
            field(`${kind}:${section.id}:title`, section.title),
            field(`${kind}:${section.id}:body`, section.body),
          ]);
        return [
          field("title", draft.title),
          field("eyebrow", draft.eyebrow),
          field("excerpt", draft.excerpt),
          field("seoTitle", draft.seoTitle),
          field("seoDescription", draft.seoDescription),
          field("body", draft.body),
          field("ctaLabel", draft.ctaLabel),
          field("heroImageAlt", draft.heroImageAlt),
          field("calloutEyebrow", draft.calloutEyebrow),
          field("calloutHeading", draft.calloutHeading),
          field("calloutCtaHref", draft.calloutCtaHref),
          field("heroOpeningLabel", draft.heroOpeningLabel),
          field("heroCountLabel", draft.heroCountLabel),
          field("heroQualifier", draft.heroQualifier),
          field("detailShopLabel", draft.detailShopLabel),
          field("detailCollectionsLabel", draft.detailCollectionsLabel),
          field("detailScrollLabel", draft.detailScrollLabel),
          field("detailManifestoEyebrow", draft.detailManifestoEyebrow),
          field("detailManifestoGhost", draft.detailManifestoGhost),
          field("detailStoryEyebrow", draft.detailStoryEyebrow),
          field("detailAccentCodeLabel", draft.detailAccentCodeLabel),
          field("detailTeaserEyebrow", draft.detailTeaserEyebrow),
          field("detailTeaserHeading", draft.detailTeaserHeading),
          field("detailTeaserShopLabel", draft.detailTeaserShopLabel),
          field("detailCatalogEyebrow", draft.detailCatalogEyebrow),
          field("detailCatalogHeading", draft.detailCatalogHeading),
          field("quote", draft.quote),
          field("secondaryTitle", draft.secondaryTitle),
          field("secondaryBody", draft.secondaryBody),
          field("archiveSectionLabel", draft.archiveSectionLabel),
          field("editSectionEyebrow", draft.editSectionEyebrow),
          field("editSectionTitle", draft.editSectionTitle),
          field("editSectionBody", draft.editSectionBody),
          field("editSectionViewAllLabel", draft.editSectionViewAllLabel),
          field("materialSectionEyebrow", draft.materialSectionEyebrow),
          field("materialSectionTitle", draft.materialSectionTitle),
          field("materialSectionNoteLabel", draft.materialSectionNoteLabel),
          field("manifestoSectionLabel", draft.manifestoSectionLabel),
          field("manifestoSectionAttribution", draft.manifestoSectionAttribution),
          field("finalCtaLabel", draft.finalCtaLabel),
          field("finalSecondaryCtaLabel", draft.finalSecondaryCtaLabel),
          field("finalSecondaryCtaHref", draft.finalSecondaryCtaHref),
          field("finalFooterTitle", draft.finalFooterTitle),
          field("finalContactLabel", draft.finalContactLabel),
          field("legalIntro", draft.legalIntro),
          field("legalLastUpdatedLabel", draft.legalLastUpdatedLabel),
          ...draft.materials.flatMap((material, index) => [
            field(`material${index + 1}Name`, material.name),
            field(`material${index + 1}Category`, material.category),
            field(`material${index + 1}Description`, material.description),
            field(`material${index + 1}Properties`, material.properties),
            field(`material${index + 1}ImageAlt`, material.imageAlt),
          ]),
          ...sectionFields("legal", draft.legalSections),
          ...sectionFields("service", draft.serviceSections),
          ...SHOP_PAGE_COPY_KEYS.map((key) => field(key, draft[key])),
        ];
      })}
      {/* Structure (ids + order) is English-owned and shared across locales. */}
      {draftByLocale[SOURCE_LOCALE]?.legalSections.map((section) => (
        <input key={`legal-id-${section.id}`} type="hidden" name="legalSectionIds" value={section.id} readOnly />
      ))}
      {draftByLocale[SOURCE_LOCALE]?.serviceSections.map((section) => (
        <input key={`service-id-${section.id}`} type="hidden" name="serviceSectionIds" value={section.id} readOnly />
      ))}
    </div>
  );
}

function homeSectionsOnSite(form: HTMLFormElement | null) {
  if (!form) return 0;
  return [...form.querySelectorAll<HTMLInputElement>('input[type="checkbox"][name$="SectionEnabled"]')]
    .filter((input) => input.checked).length;
}

/** Sticky Save focus scrolls the admin pane to the button's layout position. */
function restoreKeptAdminScroll(top: number | null) {
  if (top === null) return;
  const root = getAdminScrollRoot();
  if (root) root.scrollTop = top;
}

const EMPTY_PAGE_CONFLICT_SIGNALS: CatalogConflictSignals = {
  state: "unknown",
  totalCount: null,
  checkedAt: null,
  products: {},
  recentlyUpdatedProducts: {},
};

export function PageEditor({
  page,
  productOptions = [],
  collectionOptions = [],
  onUpdated,
  translationLocales = DEFAULT_TRANSLATION_LOCALES,
  initialConflictSignals,
  serpHost,
}: {
  page: SavedPagePayload;
  productOptions?: HomeEditProductOption[];
  collectionOptions?: HomeArchiveCollectionOption[];
  onUpdated?: (page: SavedPagePayload) => void;
  /** Every non-English locale to render a tab for. Defaults to Portuguese only, matching every editor's behavior before the registry drove this. */
  translationLocales?: AdminTranslationLocale[];
  initialConflictSignals?: CatalogConflictSignals;
  /** Public host for the search preview. Passed from the server so SSR and the browser render the same URL. */
  serpHost?: string;
}) {
  const [conflictSignals] = useSyncedState(initialConflictSignals ?? EMPTY_PAGE_CONFLICT_SIGNALS);
  const [state, setState] = useState<PageActionState>({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [homeSectionOpen, setHomeSectionOpen] = useState(INITIAL_HOME_SECTION_OPEN);
  const keptScrollTop = useRef<number | null>(null);
  const [staleDeployment, setStaleDeployment] = useState(false);
  const [draftPreserved, setDraftPreserved] = useState(false);
  const [isPending, startTransition] = useTransition();
  const heroVideoFileRef = useRef<File | null>(null);
  const movementVideoFileRef = useRef<File | null>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [heroHasVideo, setHeroHasVideo] = useState(() => Boolean(
    typeof (page.content as EditablePageContent | null)?.heroVideo === "string"
    && (page.content as EditablePageContent).heroVideo,
  ));
  const formRef = useRef<HTMLFormElement>(null);
  const validation = useAdminFormValidation<"finalContactEmail" | "finalContactLabel">({ formRef });
  const content = (page.content ?? {}) as EditablePageContent;
  function translationCopyFor(code: string): EditablePageCopy {
    const row = page.translations?.find((translation) => translation.locale === code);
    if (row) {
      return {
        ...(row.content as EditablePageCopy ?? {}),
        title: row.title,
        excerpt: row.excerpt ?? "",
        seoTitle: row.seoTitle ?? "",
        seoDescription: row.seoDescription ?? "",
      };
    }
    // The pre-PageTranslation-table content.translations.pt blob is a
    // Portuguese-only legacy fallback — no other locale ever had one.
    return code === "pt" ? content.translations?.pt ?? {} : {};
  }
  const isHomePage = page.slug === "home";
  const isAboutPage = page.slug === "about";
  const isOfferPage = page.slug === "offer";
  const isTermsPage = page.slug === "terms-and-conditions";
  const isShopPage = page.slug === "shop";
  const isCollectionsPage = page.slug === "collections";
  const isServicePage = SERVICE_PAGE_SLUGS.includes(page.slug as ServicePageSlug);
  const isLegalDocumentPage = isLegalDocumentSlug(page.slug);
  // Shop and the 4 service pages render Title as their on-page H1 too (like home/about
  // already do). Collections keeps Title as SEO/meta only — on-page heading is secondaryTitle.
  const titleIsMetaOnly = isCollectionsPage;
  // Quote never renders on any of these three page kinds; CTA href likewise
  // (Shop's CTA always points to /collections — only its label is editable).
  // Collections uses dedicated editor sections instead of these generic fields.
  const hideDeadCopyFields = isShopPage || isServicePage || isCollectionsPage;
  // Eyebrow/CTA label/Secondary title & body power Shop's "Browse the
  // Collections" callout at the bottom of /shop — dead for Service pages;
  // Collections maps those concepts in CollectionsPageEditorSections.
  const hideShopCalloutFields = isServicePage || isCollectionsPage;
  const legalShippedByLocale = Object.fromEntries(
    [SOURCE_LOCALE, ...translationLocales.map(({ code }) => code)].map((code) => [
      code,
      // Inline type guard so `page.slug` narrows to LegalDocumentSlug.
      isLegalDocumentSlug(page.slug)
        ? shippedLegalEntries(page.slug, code === "pt" ? "pt" : "en")
        : [],
    ]),
  ) as Record<string, LegalSectionEntry[]>;
  const serviceShippedByLocale = Object.fromEntries(
    [SOURCE_LOCALE, ...translationLocales.map(({ code }) => code)].map((code) => [
      code,
      isServicePageSlug(page.slug)
        ? shippedServiceEntries(page.slug, code === "pt" ? "pt" : "en")
        : [],
    ]),
  ) as Record<string, LegalSectionEntry[]>;
  const { pushToast } = useAdminToast();
  const tabs: AdminLocaleTab[] = [{ code: SOURCE_LOCALE, label: "English" }, ...translationLocales];
  const [activeLocale, selectLocale] = useAdminActiveLocale(`page:${page.slug}`, tabs);
  const [draftByLocale, setDraftByLocale] = useState<Record<string, PageLocaleDraft>>(() => {
    const english = draftFromCopy(
      {
        ...content,
        title: page.title,
        excerpt: page.excerpt ?? "",
        seoTitle: page.seoTitle ?? "",
        seoDescription: page.seoDescription ?? "",
      },
      undefined,
      {
        legalShipped: legalShippedByLocale[SOURCE_LOCALE],
        serviceShipped: serviceShippedByLocale[SOURCE_LOCALE],
      },
    );
    return {
      [SOURCE_LOCALE]: english,
      ...Object.fromEntries(translationLocales.map(({ code }) => {
        const draft = draftFromCopy(translationCopyFor(code), content, {
          legalShipped: legalShippedByLocale[code] ?? [],
          serviceShipped: serviceShippedByLocale[code] ?? [],
        });
        draft.materials = english.materials.map((enMaterial, index) => {
          const localized = draft.materials[index];
          return emptyMaterial({
            id: enMaterial.id,
            image: enMaterial.image,
            name: localized?.name ?? "",
            category: localized?.category ?? "",
            description: localized?.description ?? "",
            properties: localized?.properties ?? "",
            imageAlt: localized?.imageAlt ?? "",
          });
        });
        draft.legalSections = alignDocumentSectionsToEnglish(
          english.legalSections,
          draft.legalSections,
          legalShippedByLocale[code] ?? [],
        );
        draft.serviceSections = alignDocumentSectionsToEnglish(
          english.serviceSections,
          draft.serviceSections,
          serviceShippedByLocale[code] ?? [],
        );
        return [code, draft];
      })),
    };
  });
  const [handleByLocale, setHandleByLocale] = useState<Record<string, string>>(() =>
    Object.fromEntries(translationLocales.map(({ code }) =>
      [code, page.translations?.find((translation) => translation.locale === code)?.localizedHandle ?? ""],
    )),
  );
  const [editProductIds, setEditProductIds] = useState<string[]>(() => {
    if (content.editProductIds?.length) return [...content.editProductIds, "", "", "", ""].slice(0, 4);
    const approvedDefaults = DEFAULT_HOME_EDIT_PRODUCT_TITLES.map(
      (title) => productOptions.find((product) => product.title === title)?.id ?? "",
    );
    return approvedDefaults.every(Boolean) ? approvedDefaults : ["", "", "", ""];
  });
  const [finalCtaProductIds, setFinalCtaProductIds] = useState<string[]>(() =>
    [...(content.finalCtaProductIds ?? []), "", "", "", ""].slice(0, 4),
  );
  const [contactEnabled, setContactEnabled] = useState(() => content.finalContactEnabled === true);
  const [archiveCollectionIds, setArchiveCollectionIds] = useState<string[]>(() => {
    const saved = content.archiveCollectionIds?.filter(Boolean) ?? [];
    return saved.length > 0 ? saved : [""];
  });

  // After "Admin was updated" → reload, restore the locale draft that save
  // snapshotted so a full FAQ/legal fill is not lost to version skew.
  useEffect(() => {
    const snapshot = takePageEditorDraftSnapshot(page.id);
    if (!snapshot) return;
    const locales = [SOURCE_LOCALE, ...translationLocales.map(({ code }) => code)];
    const nextDrafts = Object.fromEntries(
      locales.flatMap((locale) => {
        const draft = snapshot.draftByLocale[locale];
        return draft && typeof draft === "object" ? [[locale, draft as PageLocaleDraft]] : [];
      }),
    );
    if (Object.keys(nextDrafts).length === 0) return;
    // One-time post-mount sync from sessionStorage (SSR cannot see it) — same
    // documented exception as useAdminActiveLocale.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDraftByLocale((prev) => ({ ...prev, ...nextDrafts }));
    if (snapshot.handleByLocale) setHandleByLocale(snapshot.handleByLocale);
    if (Array.isArray(snapshot.editProductIds)) {
      setEditProductIds([...snapshot.editProductIds, "", "", "", ""].slice(0, 4));
    }
    if (Array.isArray(snapshot.finalCtaProductIds)) {
      setFinalCtaProductIds([...snapshot.finalCtaProductIds, "", "", "", ""].slice(0, 4));
    }
    if (Array.isArray(snapshot.archiveCollectionIds) && snapshot.archiveCollectionIds.length > 0) {
      setArchiveCollectionIds(snapshot.archiveCollectionIds);
    }
    setContactEnabled(snapshot.contactEnabled === true);
    pushToast({
      message: "Restored unsaved edits from before the reload. Review and save again.",
      tone: "success",
    });
    // Intentionally once per page id mount — snapshot is consumed on take.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- restore only on mount / page id change
  }, [page.id]);

  /** Shared image URLs live in EN content; keep draft slots in sync after save remounts. */
  function syncMaterialImagesFromContent(nextContent: EditablePageContent) {
    const savedImages = nextContent.materialLexicon ?? [];
    setDraftByLocale((prev) =>
      Object.fromEntries(
        Object.entries(prev).map(([locale, localeDraft]) => [
          locale,
          {
            ...localeDraft,
            materials: localeDraft.materials.map((material, index) => {
              const savedImage = savedImages[index]?.image;
              return {
                ...material,
                image: typeof savedImage === "string" ? savedImage : material.image,
              };
            }),
          },
        ]),
      ),
    );
  }

  // After save + router.refresh (or local page from onUpdated), re-hydrate
  // selection lists from the saved page. Adjust during render on updatedAt
  // only — not content identity — so typing is not wiped mid-edit
  // (React “adjusting state when a prop changes”).
  const savedUpdatedAt = new Date(page.updatedAt).getTime();
  const [hydratedUpdatedAt, setHydratedUpdatedAt] = useState(savedUpdatedAt);
  if (savedUpdatedAt !== hydratedUpdatedAt) {
    setHydratedUpdatedAt(savedUpdatedAt);
    const nextContent = (page.content ?? {}) as EditablePageContent;
    const savedCollections = nextContent.archiveCollectionIds?.filter(Boolean) ?? [];
    setArchiveCollectionIds(savedCollections.length > 0 ? savedCollections : [""]);
    setFinalCtaProductIds([...(nextContent.finalCtaProductIds ?? []), "", "", "", ""].slice(0, 4));
    setContactEnabled(nextContent.finalContactEnabled === true);
    syncMaterialImagesFromContent(nextContent);
    if (nextContent.editProductIds?.length) {
      setEditProductIds([...nextContent.editProductIds, "", "", "", ""].slice(0, 4));
    } else if (Array.isArray(nextContent.editProductIds)) {
      // Explicit empty save — clear slots (do not revive title-matched defaults).
      setEditProductIds(["", "", "", ""]);
    } else {
      const approvedDefaults = DEFAULT_HOME_EDIT_PRODUCT_TITLES.map(
        (title) => productOptions.find((product) => product.title === title)?.id ?? "",
      );
      setEditProductIds(approvedDefaults.every(Boolean) ? approvedDefaults : ["", "", "", ""]);
    }
  }

  const draft = draftByLocale[activeLocale];
  const isEn = activeLocale === SOURCE_LOCALE;
  const activeLabel = tabs.find((tab) => tab.code === activeLocale)?.label ?? activeLocale;
  const [finalCtaForcedOpen, setFinalCtaForcedOpen] = useState(false);
  const snapshotRef = useRef<Record<string, string>>({});
  const [dirtyLocales, setDirtyLocales] = useState<Set<string>>(new Set());
  const [homeOnSite, setHomeOnSite] = useState(() =>
    Object.values(resolveHomeSectionVisibility(content)).filter(Boolean).length,
  );
  const translationCodes = translationLocales.map(({ code }) => code);

  function refreshDirty() {
    const form = formRef.current;
    if (!form) return;
    const current = snapshotPageForm(form);
    setDirtyLocales(dirtyPageLocales(current, snapshotRef.current, translationCodes));
    if (page.slug === "home") setHomeOnSite(homeSectionsOnSite(form));
  }

  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    snapshotRef.current = snapshotPageForm(form);
    setDirtyLocales(new Set());
    // A microtask can run before React commits a controlled field. The dirty
    // re-render then writes the previous value back and the keystroke is lost.
    let timer = 0;
    const onChange = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => refreshDirty(), 0);
    };
    form.addEventListener("input", onChange);
    form.addEventListener("change", onChange);
    return () => {
      window.clearTimeout(timer);
      form.removeEventListener("input", onChange);
      form.removeEventListener("change", onChange);
    };
    // Snapshot once the loaded form is on screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page.id]);

  useEffect(() => {
    refreshDirty();
    // Controlled draft updates write hidden fields after render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftByLocale, handleByLocale, editProductIds, finalCtaProductIds, archiveCollectionIds, contactEnabled]);

  const { leaveModal } = useUnsavedLeaveGuard(dirtyLocales.size > 0);

  function updateField<K extends keyof PageLocaleDraft>(key: K, value: PageLocaleDraft[K]) {
    setDraftByLocale((prev) => ({ ...prev, [activeLocale]: { ...prev[activeLocale], [key]: value } }));
  }

  function updateMaterial(index: number, key: keyof MaterialDraft, value: string) {
    if (key === "id" || key === "panelOpen") return;
    setDraftByLocale((prev) => {
      if (key === "image") {
        return Object.fromEntries(
          Object.entries(prev).map(([locale, draft]) => [
            locale,
            {
              ...draft,
              materials: draft.materials.map((material, slot) =>
                slot === index ? { ...material, image: value } : material,
              ),
            },
          ]),
        );
      }
      const materials = prev[activeLocale].materials.map((material, slot) =>
        slot === index ? { ...material, [key]: value } : material,
      );
      return { ...prev, [activeLocale]: { ...prev[activeLocale], materials } };
    });
  }

  function setMaterialPanelOpen(index: number, open: boolean) {
    setDraftByLocale((prev) =>
      Object.fromEntries(
        Object.entries(prev).map(([locale, draft]) => [
          locale,
          {
            ...draft,
            materials: draft.materials.map((material, slot) =>
              slot === index ? { ...material, panelOpen: open } : material,
            ),
          },
        ]),
      ),
    );
  }

  /** Structural add/remove/reorder — keeps every locale's slots aligned; images travel with the EN order. */
  function setMaterials(next: MaterialDraft[]) {
    setDraftByLocale((prev) => {
      const englishNext = next.map((item) => {
        const existing = prev[SOURCE_LOCALE]?.materials.find((material) => material.id === item.id);
        return {
          ...item,
          image: item.image || existing?.image || "",
          panelOpen: item.panelOpen ?? existing?.panelOpen ?? false,
        };
      });
      return Object.fromEntries(
        Object.entries(prev).map(([locale, draft]) => {
          if (locale === SOURCE_LOCALE) {
            return [locale, { ...draft, materials: englishNext }];
          }
          const byId = new Map(draft.materials.map((material) => [material.id, material]));
          return [
            locale,
            {
              ...draft,
              materials: englishNext.map((enItem) => {
                const existing = byId.get(enItem.id);
                return existing
                  ? { ...existing, image: enItem.image, panelOpen: enItem.panelOpen }
                  : emptyMaterial({
                      id: enItem.id,
                      image: enItem.image,
                      panelOpen: enItem.panelOpen,
                    });
              }),
            },
          ];
        }),
      );
    });
  }

  function createMaterial(): MaterialDraft {
    return emptyMaterial({ panelOpen: true });
  }

  function setDocumentSections(
    kind: "legal" | "service",
    next: DocumentSectionDraft[] | ((current: DocumentSectionDraft[]) => DocumentSectionDraft[]),
  ) {
    setDraftByLocale((prev) => {
      const key = kind === "legal" ? "legalSections" : "serviceSections";
      const activeCurrent = prev[activeLocale]?.[key] ?? [];
      const requested = typeof next === "function" ? next(activeCurrent) : next;
      const englishCurrent = prev[SOURCE_LOCALE]?.[key] ?? [];
      const enById = new Map(englishCurrent.map((section) => [section.id, section]));
      // Structure (ids + order) follows the editor action; English keeps its own copy fields.
      const englishNext = requested.map((item) => {
        const existing = enById.get(item.id);
        return existing
          ? { ...existing, id: item.id, panelOpen: item.panelOpen }
          : item;
      });
      const shippedByLocale = kind === "legal" ? legalShippedByLocale : serviceShippedByLocale;

      return Object.fromEntries(
        Object.entries(prev).map(([locale, draft]) => {
          if (locale === SOURCE_LOCALE) {
            return [locale, { ...draft, [key]: englishNext }];
          }
          return [
            locale,
            {
              ...draft,
              [key]: alignDocumentSectionsToEnglish(
                englishNext,
                draft[key],
                shippedByLocale[locale] ?? [],
              ),
            },
          ];
        }),
      );
    });
  }

  function updateDocumentSection(
    kind: "legal" | "service",
    sectionId: string,
    key: "label" | "title" | "body",
    value: string,
  ) {
    const listKey = kind === "legal" ? "legalSections" : "serviceSections";
    setDraftByLocale((prev) => ({
      ...prev,
      [activeLocale]: {
        ...prev[activeLocale],
        [listKey]: prev[activeLocale][listKey].map((section) =>
          section.id === sectionId ? { ...section, [key]: value } : section,
        ),
      },
    }));
  }

  function setDocumentSectionPanelOpen(kind: "legal" | "service", index: number, open: boolean) {
    const listKey = kind === "legal" ? "legalSections" : "serviceSections";
    setDraftByLocale((prev) => ({
      ...prev,
      [activeLocale]: {
        ...prev[activeLocale],
        [listKey]: prev[activeLocale][listKey].map((section, sectionIndex) =>
          sectionIndex === index ? { ...section, panelOpen: open } : section,
        ),
      },
    }));
  }

  function createDocumentSection(kind: "legal" | "service"): DocumentSectionDraft {
    const existing = draftByLocale[SOURCE_LOCALE]?.[kind === "legal" ? "legalSections" : "serviceSections"] ?? [];
    const id = uniqueLegalSectionId(`section ${existing.length + 1}`, existing.map((section) => section.id));
    return emptyDocumentSection({ id, label: "", panelOpen: true });
  }

  function formAction(formData: FormData) {
    startTransition(async () => {
      try {
        const pendingHero = heroVideoFileRef.current;
        const pendingMovement = movementVideoFileRef.current;
        const photoInput = formRef.current?.elements.namedItem("heroImageFile");
        const chosenPhoto = photoInput instanceof HTMLInputElement ? photoInput.files?.[0] : undefined;
        if (chosenPhoto && chosenPhoto.size > 0) formData.set("heroImageFile", chosenPhoto);
        if (pendingHero || pendingMovement) {
          const abort = new AbortController();
          uploadAbortRef.current = abort;
          flushSync(() => setUploadProgress(0));
          if (pendingHero) {
            const uploaded = await uploadSiteVideo({
              file: pendingHero,
              slot: "pageHero",
              signal: abort.signal,
              onProgress: ({ loaded, total }) => {
                flushSync(() => setUploadProgress(total ? Math.round((loaded / total) * 100) : 0));
              },
            });
            formData.set("heroVideo", uploaded.url);
            formData.set("removeHeroVideo", "0");
            const heroInput = formRef.current?.elements.namedItem("heroVideo");
            if (heroInput instanceof HTMLInputElement) heroInput.value = uploaded.url;
          }
          if (pendingMovement) {
            const uploaded = await uploadSiteVideo({
              file: pendingMovement,
              slot: "movementVideo",
              signal: abort.signal,
              onProgress: ({ loaded, total }) => {
                flushSync(() => setUploadProgress(total ? Math.round((loaded / total) * 100) : 0));
              },
            });
            formData.set("movementVideo", uploaded.url);
            formData.set("removeMovementVideo", "0");
            const movementInput = formRef.current?.elements.namedItem("movementVideo");
            if (movementInput instanceof HTMLInputElement) movementInput.value = uploaded.url;
          }
        }
        const result = await savePageAction(stripVideoFiles(formData));
        if (result.success) {
          heroVideoFileRef.current = null;
          movementVideoFileRef.current = null;
        }
        setState(result);
        setConfirmOpen(false);
        validation.showFieldErrors(result.fieldErrors ?? {});
        if (result.error) pushToast({ message: result.error, tone: "error" });
        if (result.success) pushToast({ message: result.success, tone: "success" });
        if (result.page) {
          const saved = (result.page.content ?? {}) as EditablePageContent;
          const savedCollections = saved.archiveCollectionIds?.filter(Boolean) ?? [];
          setArchiveCollectionIds(savedCollections.length > 0 ? savedCollections : [""]);
          // Always mirror saved slots (including explicit empty) so soft refresh
          // cannot leave stale empty Product showcase rows after a first fill.
          setEditProductIds([...(saved.editProductIds ?? []), "", "", "", ""].slice(0, 4));
          setFinalCtaProductIds([...(saved.finalCtaProductIds ?? []), "", "", "", ""].slice(0, 4));
          setContactEnabled(saved.finalContactEnabled === true);
          // Must run before remount (`key={page.updatedAt}`) clears the file input —
          // otherwise Current keeps the pre-upload URL and the next save can write it back.
          syncMaterialImagesFromContent(saved);
          restoreKeptAdminScroll(keptScrollTop.current);
          onUpdated?.(result.page);
          queueMicrotask(() => {
            if (!formRef.current) return;
            snapshotRef.current = snapshotPageForm(formRef.current);
            setDirtyLocales(new Set());
          });
        }
      } catch (error) {
        setConfirmOpen(false);
        setUploadProgress(null);
        uploadAbortRef.current = null;
        if (isStaleDeploymentError(error)) {
          // Catch here so the route error boundary does not unmount the form
          // before we can snapshot the draft for post-reload restore.
          const preserved = writePageEditorDraftSnapshot(page.id, {
            draftByLocale,
            handleByLocale,
            editProductIds,
            finalCtaProductIds,
            archiveCollectionIds,
            contactEnabled,
          });
          setDraftPreserved(preserved);
          setStaleDeployment(true);
          return;
        }
        const message = error instanceof Error ? error.message : "Page could not be saved.";
        setState({ error: message });
        pushToast({ message, tone: "error" });
      } finally {
        setUploadProgress(null);
        uploadAbortRef.current = null;
      }
    });
  }

  function requestSave() {
    setState({});
    if (!contactEnabled) {
      validation.showFieldErrors({});
      openSaveConfirm();
      return;
    }

    const emailValue = String(
      (formRef.current?.elements.namedItem("finalContactEmail") as HTMLInputElement | null)?.value ?? "",
    ).trim();
    const errors: Partial<Record<"finalContactEmail" | "finalContactLabel", string>> = {};
    if (!draft.finalContactLabel.trim()) {
      errors.finalContactLabel = "Enter a contact link label.";
    }
    if (!emailValue) {
      errors.finalContactEmail = "Enter a contact email.";
    } else if (!isValidOptionalEmail(emailValue)) {
      errors.finalContactEmail = OPTIONAL_EMAIL_ERROR;
    }
    validation.showFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setFinalCtaForcedOpen(true);
      const fieldName = errors.finalContactEmail ? "finalContactEmail" : "finalContactLabel";
      queueMicrotask(() => {
        const field = formRef.current?.querySelector<HTMLElement>(`[name="${fieldName}"], [data-validation-for="${fieldName}"]`);
        field?.scrollIntoView({ block: "center" });
      });
      return;
    }
    openSaveConfirm();
  }

  function rememberSaveScroll(target: EventTarget | null) {
    if (!(target instanceof Element) || target.closest('[role="dialog"]')) return;
    const button = target.closest("button");
    if (!button) return;
    const label = button.getAttribute("aria-label") ?? "";
    const isSave = button.getAttribute("data-component") === "SaveButtons" || label === "Save changes";
    if (!isSave) return;
    keptScrollTop.current = getAdminScrollRoot()?.scrollTop ?? 0;
  }

  function restoreSaveScroll() {
    restoreKeptAdminScroll(keptScrollTop.current);
    window.requestAnimationFrame(() => {
      restoreKeptAdminScroll(keptScrollTop.current);
      window.requestAnimationFrame(() => restoreKeptAdminScroll(keptScrollTop.current));
    });
  }

  function openSaveConfirm() {
    setConfirmOpen(true);
    restoreSaveScroll();
  }

  const published = pageStatusLabel(page) === "PUBLISHED";
  const localeProgress = Object.fromEntries(tabs.map((tab) => {
    const readiness = pageLocaleReadiness(
      {
        slug: page.slug,
        title: draftByLocale[SOURCE_LOCALE]?.title ?? page.title,
        excerpt: draftByLocale[SOURCE_LOCALE]?.excerpt ?? page.excerpt,
        seoTitle: draftByLocale[SOURCE_LOCALE]?.seoTitle ?? page.seoTitle,
        seoDescription: draftByLocale[SOURCE_LOCALE]?.seoDescription ?? page.seoDescription,
        content: {
          ...(page.content && typeof page.content === "object" ? page.content as Record<string, unknown> : {}),
          ...draftByLocale[SOURCE_LOCALE],
        },
        translations: translationLocales.map(({ code }) => ({
          locale: code,
          title: draftByLocale[code]?.title ?? "",
          excerpt: draftByLocale[code]?.excerpt ?? "",
          seoTitle: draftByLocale[code]?.seoTitle ?? "",
          seoDescription: draftByLocale[code]?.seoDescription ?? "",
          content: draftByLocale[code] ?? {},
        })),
      },
      tab.code,
      { published },
    );
    return [tab.code, readiness.percent];
  }));
  const pageConflict = conflictSignals.products[page.id];
  const conflictCount = pageConflict ? productConflictCount(pageConflict) : 0;
  const heroImage = typeof content.heroImage === "string" ? content.heroImage : null;
  const openOnSitePath = localePath(
    activeLocale,
    isHomePage ? "/" : `/${(isEn ? page.slug : handleByLocale[activeLocale] || page.slug).trim() || page.slug}`,
  );
  const sectionCount = isLegalDocumentPage ? draft.legalSections.length : draft.serviceSections.length;
  const aside = isHomePage
    ? `${homeOnSite} of 6 sections on site`
    : (isLegalDocumentPage || isServicePage)
      ? `${sectionCount} section${sectionCount === 1 ? "" : "s"}`
      : undefined;

  return (
    // Collapsed panels use visibility:hidden; native constraints cannot focus
    // those fields (e.g. type=email). noValidate + useAdminFormValidation show
    // field chrome instead of the browser's unfocusable-control error.
    <form
      data-component="PageEditor"
      ref={formRef}
      action={formAction}
      noValidate
      className="grid gap-4 adm-glass adm-pe"
      onPointerDownCapture={(event: PointerEvent<HTMLFormElement>) => rememberSaveScroll(event.target)}
      onKeyDownCapture={(event: KeyboardEvent<HTMLFormElement>) => {
        if (event.key === "Enter" || event.key === " ") rememberSaveScroll(event.target);
      }}
    >
      <input type="hidden" name="pageId" value={page.id} />
      <input type="hidden" name="slug" value={page.slug} />
      <HiddenLocaleFields draftByLocale={draftByLocale} />

      <AdminEditorShell
        backHref="/admin/pages"
        backLabel="Back to pages"
        noun="page"
        name={pageListTitle(page)}
        slug={page.slug}
        photoUrl={heroImage}
        icon={pageFallbackIcon(page.slug)}
        workflowState={pageStatusLabel(page)}
        pending={isPending}
        dirty={dirtyLocales.size > 0}
        onSave={requestSave}
        error={state.error}
        saveNote={uploadProgress !== null ? (
          <div className="grid gap-1">
            <p className="adm-media-field__note">Uploading video… {uploadProgress}%</p>
            <AdminButton type="button" variant="ghost" onClick={() => uploadAbortRef.current?.abort()}>
              Cancel
            </AdminButton>
          </div>
        ) : null}
        locales={
          <AdminLocaleTabs
            embedded
            active={activeLocale}
            onSelect={selectLocale}
            locales={tabs}
            progress={localeProgress}
            dirtyLocales={dirtyLocales}
          />
        }
        aside={aside}
        status={
          conflictCount > 0 ? (
            <Link
              href={`/admin/translations?entityType=PAGE&entityId=${page.id}`}
              className="adm-btn-secondary"
              data-attention="true"
            >
              {conflictCount} conflict{conflictCount === 1 ? "" : "s"}
            </Link>
          ) : null
        }
        actions={
          published && page.slug !== "manifesto" ? (
            <a href={openOnSitePath} className="adm-btn-secondary" target="_blank" rel="noreferrer">
              Open on site
            </a>
          ) : null
        }
      >
        <div className="adm-pe-grid">
          <div className="adm-pe-main">
        {isHomePage ? (
            <HomePageEditorSections
              key={new Date(page.updatedAt).toISOString()}
              content={content}
              draft={draft}
              activeLocale={activeLocale}
              updateField={updateField as HomePageEditorSectionsProps["updateField"]}
              updateMaterial={updateMaterial}
              setMaterialPanelOpen={setMaterialPanelOpen}
              setMaterials={setMaterials}
              createMaterial={createMaterial}
              editProductIds={editProductIds}
              setEditProductIds={setEditProductIds}
              finalCtaProductIds={finalCtaProductIds}
              setFinalCtaProductIds={setFinalCtaProductIds}
              productOptions={productOptions}
              archiveCollectionIds={archiveCollectionIds}
              setArchiveCollectionIds={setArchiveCollectionIds}
              collectionOptions={collectionOptions}
              sectionOpen={homeSectionOpen}
              onSectionOpenChange={(section: HomeSectionCardKey, open: boolean) => {
                setHomeSectionOpen((current) => ({ ...current, [section]: open }));
              }}
              contactEnabled={contactEnabled}
              setContactEnabled={(next) => {
                setContactEnabled(next);
                validation.showFieldErrors({});
              }}
              contactLabelError={validation.fieldErrors.finalContactLabel}
              contactLabelErrorId={validation.fieldErrorId("finalContactLabel")}
              onContactLabelEdit={() => validation.clearFieldError("finalContactLabel")}
              contactEmailError={validation.fieldErrors.finalContactEmail}
              contactEmailErrorId={validation.fieldErrorId("finalContactEmail")}
              contactEmailFieldProps={validation.fieldProps("finalContactEmail")}
              finalCtaForcedOpen={finalCtaForcedOpen}
            />
        ) : null}

        {!isHomePage && !isCollectionsPage ? (
          <AdminSectionCard icon={PanelTop} title="Page header" collapsible defaultOpen>
            <div className="grid gap-4">
              <AdminTextField
                label="Title"
                help={
                  isShopPage || isServicePage ? (
                    <AdminHelp>The big H1 heading on /{page.slug} — also sets the browser tab title.</AdminHelp>
                  ) : undefined
                }
                value={draft.title}
                onChange={(event) => updateField("title", event.target.value)}
              />
              {!isShopPage ? (
                <AdminTextField
                  label="Eyebrow"
                  help={
                    isTermsPage ? (
                      <AdminHelp>Small label above the title on /terms-and-conditions. Blank uses the default for this language.</AdminHelp>
                    ) : isServicePage ? (
                      <AdminHelp>Small label above the H1 on /{page.slug}.</AdminHelp>
                    ) : undefined
                  }
                  value={draft.eyebrow}
                  onChange={(event) => updateField("eyebrow", event.target.value)}
                />
              ) : null}
              {isShopPage ? (
                <AdminTextField
                  label="Products available label"
                  help={<AdminHelp>Words after the red count in the hero, for example “products available”. The number is filled in by the page. Leave blank to use this language’s singular and plural.</AdminHelp>}
                  value={draft.shopAvailableCountLabel}
                  onChange={(event) => updateField("shopAvailableCountLabel", event.target.value)}
                  placeholder="products available"
                />
              ) : null}
              {isAboutPage || isShopPage || isServicePage || page.slug === "privacy" ? (
                <AdminRichTextField
                  label={isAboutPage ? "About introduction" : isShopPage ? "Hero description" : isServicePage ? "Intro" : "Body"}
                  help={
                    isShopPage ? (
                      <AdminHelp>The paragraph under the hero heading on /shop.</AdminHelp>
                    ) : isServicePage ? (
                      <AdminHelp>The paragraph under the heading on /{page.slug}, above the sections below.</AdminHelp>
                    ) : undefined
                  }
                  value={draft.body}
                  onChange={(value) => updateField("body", value)}
                />
              ) : null}
              {!hideDeadCopyFields || isTermsPage || isShopPage || isServicePage ? (
                <AdminRichTextField
                  label="Excerpt"
                  help={
                    isTermsPage ? (
                      <AdminHelp>Paragraph under the title on /terms-and-conditions. A value saved for this language replaces the default.</AdminHelp>
                    ) : hideDeadCopyFields ? (
                      <AdminHelp>Fallback search description when SEO description is blank. Not shown on the page itself.</AdminHelp>
                    ) : undefined
                  }
                  value={draft.excerpt}
                  onChange={(value) => updateField("excerpt", value)}
                />
              ) : null}
              {isLegalDocumentPage && (isOfferPage || isTermsPage) ? (
                <AdminRichTextField
                  label="Intro paragraph"
                  value={draft.legalIntro}
                  onChange={(value) => updateField("legalIntro", value)}
                />
              ) : null}
              {isLegalDocumentPage ? (
                <div className="adm-pe-fields">
                  <AdminTextField
                    label="Last updated label"
                    help={<AdminHelp>Per language. Leave blank to use the dictionary for that language.</AdminHelp>}
                    value={draft.legalLastUpdatedLabel}
                    onChange={(event) => updateField("legalLastUpdatedLabel", event.target.value)}
                  />
                  <AdminTextField
                    label="Last updated"
                    help={<AdminHelp>Shared across languages — one date, not translated copy. Type day, English month, year (for example 5 September 2026). The storefront writes the month from the dictionary of the active language.</AdminHelp>}
                    name="legalLastUpdated"
                    defaultValue={content.legalLastUpdated ?? ""}
                    placeholder="e.g. 5 September 2026"
                  />
                </div>
              ) : null}
              {isAboutPage ? (
                <div className="adm-pe-fields">
                  <AdminTextField
                    label="CTA label"
                    value={draft.ctaLabel}
                    onChange={(event) => updateField("ctaLabel", event.target.value)}
                  />
                  <AdminHrefField
                    label="CTA href"
                    help={
                      <AdminHelp>
                        Shared across languages — locale-free (`/shop`). Typing `/pt/shop` is accepted and saved as `/shop`.
                      </AdminHelp>
                    }
                    name="ctaHref"
                    locale={activeLocale}
                    defaultValue={content.ctaHref ?? ""}
                    placeholder="/products/…"
                  />
                </div>
              ) : null}
            </div>
          </AdminSectionCard>
        ) : null}

        {isCollectionsPage ? (
          <CollectionsPageEditorSections
            draft={draft}
            activeLocale={activeLocale}
            updateField={updateField}
            archiveCollectionIds={archiveCollectionIds}
            setArchiveCollectionIds={setArchiveCollectionIds}
            collectionOptions={collectionOptions}
          />
        ) : null}

        {isShopPage ? <ShopPageEditorSections draft={draft} updateField={updateField} /> : null}

        {isShopPage ? (
          <AdminSectionCard icon={PanelTop} title="Collections callout" collapsible defaultOpen>
            <div className="grid gap-4">
              <AdminTextField
                label="Eyebrow"
                help={<AdminHelp>The small red label above the heading in the “Browse the Collections” callout at the bottom of /shop.</AdminHelp>}
                value={draft.eyebrow}
                onChange={(event) => updateField("eyebrow", event.target.value)}
              />
              <AdminTextField
                label="Collections callout heading"
                help={<AdminHelp>The heading in the “Browse the Collections” callout at the bottom of /shop.</AdminHelp>}
                value={draft.secondaryTitle}
                onChange={(event) => updateField("secondaryTitle", event.target.value)}
              />
              <AdminTextField
                label="Primary button label"
                help={<AdminHelp>The button in the “Browse the Collections” callout at the bottom of /shop. Always links to /collections.</AdminHelp>}
                value={draft.ctaLabel}
                onChange={(event) => updateField("ctaLabel", event.target.value)}
              />
              <AdminRichTextField
                label="Secondary link label"
                help={<AdminHelp>The small link under the button (e.g. “About Synarava”). Always links to /about.</AdminHelp>}
                value={draft.secondaryBody}
                onChange={(value) => updateField("secondaryBody", value)}
              />
            </div>
          </AdminSectionCard>
        ) : null}

        {isServicePage ? (
          <PageDocumentSections
            slug={page.slug}
            kind="service"
            sections={draft.serviceSections}
            maxItems={MAX_DOCUMENT_SECTIONS}
            onChange={(items) => setDocumentSections("service", items)}
            onUpdate={(id, key, value) => updateDocumentSection("service", id, key, value)}
            onOpenChange={(index, open) => setDocumentSectionPanelOpen("service", index, open)}
            createSection={() => createDocumentSection("service")}
          />
        ) : null}

        {isLegalDocumentPage ? (
          <PageDocumentSections
            slug={page.slug}
            kind="legal"
            sections={draft.legalSections}
            maxItems={MAX_DOCUMENT_SECTIONS}
            onChange={(items) => setDocumentSections("legal", items)}
            onUpdate={(id, key, value) => updateDocumentSection("legal", id, key, value)}
            onOpenChange={(index, open) => setDocumentSectionPanelOpen("legal", index, open)}
            createSection={() => createDocumentSection("legal")}
          />
        ) : null}

        {isAboutPage ? (
          <>
            <AdminSectionCard icon={Type} title="Movement" collapsible defaultOpen>
              <AdminRichTextField
                label="Movement section headline"
                value={draft.quote}
                onChange={(value) => updateField("quote", value)}
              />
              <AdminMediaField
                videoUrlName="movementVideo"
                removeVideoFieldName="removeMovementVideo"
                currentVideoUrl={content.movementVideo}
                allowPhoto={false}
                onPendingVideoChange={(file) => {
                  movementVideoFileRef.current = file;
                }}
              />
            </AdminSectionCard>
            <AdminSectionCard icon={Quote} title="Manifesto" collapsible defaultOpen>
              <div className="grid gap-4">
                <AdminTextField
                  label="Manifesto headline"
                  value={draft.secondaryTitle}
                  onChange={(event) => updateField("secondaryTitle", event.target.value)}
                />
                <AdminRichTextField
                  label="Manifesto copy"
                  value={draft.secondaryBody}
                  onChange={(value) => updateField("secondaryBody", value)}
                />
              </div>
            </AdminSectionCard>
          </>
        ) : null}

        {!isHomePage && !isAboutPage && !isShopPage && !isServicePage && !isCollectionsPage && !isLegalDocumentPage ? (
          <>
            <AdminSectionCard icon={FileText} title="Text" collapsible defaultOpen>
              <div className="grid gap-4">
                <AdminRichTextField
                  label="Body"
                  value={draft.body}
                  onChange={(value) => updateField("body", value)}
                />
                <AdminRichTextField
                  label="Quote"
                  value={draft.quote}
                  onChange={(value) => updateField("quote", value)}
                />
              </div>
            </AdminSectionCard>
            <AdminSectionCard icon={PanelTop} title="Side block" collapsible defaultOpen>
              <div className="grid gap-4">
                <AdminTextField
                  label="Secondary title"
                  value={draft.secondaryTitle}
                  onChange={(event) => updateField("secondaryTitle", event.target.value)}
                />
                <AdminRichTextField
                  label="Secondary body"
                  value={draft.secondaryBody}
                  onChange={(value) => updateField("secondaryBody", value)}
                />
                <AdminTextField
                  label="CTA label"
                  value={draft.ctaLabel}
                  onChange={(event) => updateField("ctaLabel", event.target.value)}
                />
                <AdminHrefField
                  label="CTA href"
                  help={
                    <AdminHelp>
                      Shared across languages — locale-free (`/shop`). Typing `/pt/shop` is accepted and saved as `/shop`.
                    </AdminHelp>
                  }
                  name="ctaHref"
                  locale={activeLocale}
                  defaultValue={content.ctaHref ?? ""}
                  placeholder="/products/…"
                />
              </div>
            </AdminSectionCard>
          </>
        ) : null}

        {isLegalDocumentPage ? (
          <AdminSectionCard icon={FileText} title="More text" collapsible>
            <div className="grid gap-4">
              {page.slug === "privacy" ? null : (
                <AdminRichTextField
                  label="Body"
                  value={draft.body}
                  onChange={(value) => updateField("body", value)}
                />
              )}
              <AdminTextField
                label="CTA label"
                value={draft.ctaLabel}
                onChange={(event) => updateField("ctaLabel", event.target.value)}
              />
              <AdminHrefField
                label="CTA href"
                help={
                  <AdminHelp>
                    Shared across languages — locale-free (`/shop`). Typing `/pt/shop` is accepted and saved as `/shop`.
                  </AdminHelp>
                }
                name="ctaHref"
                locale={activeLocale}
                defaultValue={content.ctaHref ?? ""}
                placeholder="/products/…"
              />
              <AdminRichTextField
                label="Quote"
                value={draft.quote}
                onChange={(value) => updateField("quote", value)}
              />
              <AdminTextField
                label="Secondary title"
                value={draft.secondaryTitle}
                onChange={(event) => updateField("secondaryTitle", event.target.value)}
              />
              <AdminRichTextField
                label="Secondary body"
                value={draft.secondaryBody}
                onChange={(value) => updateField("secondaryBody", value)}
              />
            </div>
          </AdminSectionCard>
        ) : null}

        <div hidden>
          {translationLocales.map(({ code }) => (
            <input
              key={code}
              type="hidden"
              readOnly
              name={adminLocaleFieldName(code, "handle", SOURCE_LOCALE)}
              value={handleByLocale[code] ?? ""}
            />
          ))}
          {isShopPage || isServicePage || isCollectionsPage ? (
            <AdminHrefField
              label="CTA href"
              name="ctaHref"
              locale={activeLocale}
              defaultValue={content.ctaHref ?? ""}
            />
          ) : null}
          {hideShopCalloutFields ? (
            <>
              <AdminTextField label="CTA label" value={draft.ctaLabel} onChange={(event) => updateField("ctaLabel", event.target.value)} />
              <AdminTextField label="Secondary title" value={draft.secondaryTitle} onChange={(event) => updateField("secondaryTitle", event.target.value)} />
              <AdminRichTextField label="Secondary body" value={draft.secondaryBody} onChange={(value) => updateField("secondaryBody", value)} />
            </>
          ) : null}
          {hideDeadCopyFields ? (
            <AdminRichTextField label="Quote" value={draft.quote} onChange={(value) => updateField("quote", value)} />
          ) : null}
        </div>

            <AdminSectionCard icon={Search} title="Search">
              <div className="grid gap-4">
                {isCollectionsPage ? (
                  <>
                    <AdminTextField
                      label="Title"
                      help={<AdminHelp>Browser tab title and search-engine result title. Not shown on the page itself.</AdminHelp>}
                      value={draft.title}
                      onChange={(event) => updateField("title", event.target.value)}
                    />
                    <AdminRichTextField
                      label="Excerpt"
                      help={<AdminHelp>Fallback search description when SEO description is blank. Not shown on the page itself.</AdminHelp>}
                      value={draft.excerpt}
                      onChange={(value) => updateField("excerpt", value)}
                    />
                  </>
                ) : null}
                <AdminTextField
                  label="SEO title"
                  help={
                    titleIsMetaOnly ? (
                      <AdminHelp>Optional override for the search-engine result title. Blank uses Title above.</AdminHelp>
                    ) : (
                      <AdminHelp>Optional search-engine result title. Blank uses the page title.</AdminHelp>
                    )
                  }
                  value={draft.seoTitle}
                  warning={seoTitleWarning(draft.seoTitle)}
                  onChange={(event) => updateField("seoTitle", event.target.value)}
                />
                {isHomePage ? (
                  <AdminRichTextField
                    label="Search summary"
                    help={<AdminHelp>Fallback search description when SEO description is blank. Not shown in the hero.</AdminHelp>}
                    value={draft.excerpt}
                    onChange={(value) => updateField("excerpt", value)}
                  />
                ) : null}
                <AdminRichTextField
                  label="SEO description"
                  help={
                    isHomePage ? (
                      <AdminHelp>Optional search-engine result description. Blank uses the search summary.</AdminHelp>
                    ) : (
                      <AdminHelp>Optional search-engine result description. Blank uses Excerpt.</AdminHelp>
                    )
                  }
                  value={draft.seoDescription}
                  warning={seoDescriptionWarning(draft.seoDescription)}
                  onChange={(value) => updateField("seoDescription", value)}
                />
                <AdminSerpPreview
                  title={resolveSerpTitle(draft.seoTitle, draft.title)}
                  description={resolveSerpDescription(draft.seoDescription, draft.excerpt)}
                  siteHost={serpHost}
                  path={isHomePage ? localePath(activeLocale, "/") : localePath(
                    activeLocale,
                    `/${(isEn ? page.slug : handleByLocale[activeLocale] || page.slug).trim() || page.slug}`,
                  )}
                />
              </div>
            </AdminSectionCard>
          </div>
          <div className="adm-pe-side">
            {!isEn ? (
              <AdminSectionCard icon={Languages} title="Translation">
                <p className="adm-glass__caption">Empty fields show the English text.</p>
                {!isHomePage && !isBuiltInPage(page.slug) ? (
                  <AdminTextField
                    label={`URL handle (${activeLabel}, optional)`}
                    help={<AdminHelp label="URL handle guidance">Blank uses the English slug.</AdminHelp>}
                    value={handleByLocale[activeLocale] ?? ""}
                    onChange={(event) => setHandleByLocale((prev) => ({ ...prev, [activeLocale]: event.target.value }))}
                    placeholder={page.slug}
                  />
                ) : null}
              </AdminSectionCard>
            ) : null}
            <AdminSectionCard icon={ImageIcon} title={isHomePage || isAboutPage ? (heroHasVideo ? "Main video" : "Main photo") : "Main photo"}>
              <div className="grid gap-2">
                <div className="flex items-center gap-2">
                  <span className="adm-label">{isHomePage || isAboutPage ? "Hero image or video" : "Hero image"}</span>
                  <AdminHelp>
                    {isHomePage || isAboutPage
                      ? "Optional page-specific hero, shared across languages. Insert a photo, or a video MP4 / WebM up to 100 MB. The photo is the poster while a video loads or if it can't play. Uploaded images are converted to optimized WebP."
                      : "Optional page-specific hero, shared across languages. Built-in pages show a neutral header when this is empty; uploaded images are converted to optimized WebP."}
                  </AdminHelp>
                </div>
                {isHomePage || isAboutPage ? (
                  <AdminMediaField
                    photoName="heroImageFile"
                    videoUrlName="heroVideo"
                    removeVideoFieldName="removeHeroVideo"
                    removePhotoFieldName="removeHeroImage"
                    currentVideoUrl={content.heroVideo}
                    currentPhotoUrl={content.heroImage}
                    photoAlt={draft.heroImageAlt || (isHomePage ? "Home hero" : `${page.title} hero`)}
                    allowPhoto
                    onPendingVideoChange={(file) => {
                      heroVideoFileRef.current = file;
                    }}
                    onVideoPresenceChange={setHeroHasVideo}
                  />
                ) : (
                  <ImageFileField
                    name="heroImageFile"
                    currentImageUrl={content.heroImage}
                    currentImageAlt={draft.heroImageAlt || `${page.title} hero`}
                    currentImageLabel="Current hero image"
                    previewAspect="photo"
                    removeFieldName="removeHeroImage"
                  />
                )}
                <AdminTextField
                  label="Alt text"
                  value={draft.heroImageAlt}
                  onChange={(event) => updateField("heroImageAlt", event.target.value)}
                  help={<AdminHelp>{isHomePage ? "Describes the hero still for screen readers in the active language. The image file itself is shared across languages." : "Describes the hero photo for screen readers in the active language. The image file itself is shared across languages."}</AdminHelp>}
                  placeholder={isHomePage ? "e.g. Synarava jewelry still life on linen" : "e.g. Soft daylight still of the page subject"}
                />
              </div>
            </AdminSectionCard>
            <AdminSectionCard icon={Globe} title="Publishing">
              <AdminSelectField
                label="Publishing state after save"
                name="workflowState"
                defaultValue={pageStatusLabel(page) === "PUBLISHED" ? "PUBLISHED" : "DRAFT"}
              >
                <option value="DRAFT">Draft - hidden</option>
                <option value="PUBLISHED">Published - visible</option>
              </AdminSelectField>
              <dl className="adm-page-facts">
                <dt>Updated</dt>
                <dd>{formatAdminDateTime(page.updatedAt)}</dd>
                <dt>Created</dt>
                <dd>{formatAdminDateTime(page.createdAt)}</dd>
              </dl>
            </AdminSectionCard>
          </div>
        </div>
      </AdminEditorShell>
      {leaveModal}

      <AdminConfirmModal
        open={confirmOpen}
        title={`Save ${page.title}`}
        description="This writes page copy and publishing state to the database. Published pages may change the site immediately after revalidation."
        confirmLabel="Save page"
        pending={isPending}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => {
          // React form actions commit state only after the action finishes.
          // https://react.dev/reference/react-dom/components/form
          // https://github.com/facebook/react/issues/29590
          flushSync(() => {
            setConfirmOpen(false);
            if (heroVideoFileRef.current || movementVideoFileRef.current) setUploadProgress(0);
          });
          formRef.current?.requestSubmit();
        }}
      />

      {staleDeployment ? (
        <div
          className="fixed inset-0 z-[210] overflow-y-auto bg-[color-mix(in_srgb,var(--adm-bg)_92%,transparent)]"
          role="presentation"
        >
          <AdminErrorState
            staleDeployment
            draftPreserved={draftPreserved}
            onRetry={() => setStaleDeployment(false)}
            onReload={() => window.location.reload()}
          />
        </div>
      ) : null}
    </form>
  );
}
