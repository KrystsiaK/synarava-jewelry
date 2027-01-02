"use client";
/* eslint-disable no-restricted-syntax -- legacy admin form still uses raw/hidden inputs; migrate to synarava-cms in a dedicated PR */

import { useState, type Dispatch, type SetStateAction } from "react";
import { Gem, LayoutGrid, Megaphone, PanelTop, Quote, ShoppingBag } from "lucide-react";

import type { EditablePageContent } from "@/components/admin/pages/page-types";
import { ImageFileField } from "@/components/admin/shared/image-file-field";
import {
  AdminCheckboxField,
  AdminFieldShell,
  AdminHelp,
  AdminHrefField,
  AdminOrderedList,
  AdminRichTextField,
  AdminSectionCard,
  AdminSelectField,
  AdminTextField,
  useAdminFieldIds,
} from "@/components/synarava-cms";
import {
  HOME_SECTION_CONTROLS,
  HomeSectionVisibilitySwitch,
  type HomeSectionKey,
} from "@/components/admin/pages/home-section-visibility-editor";
import {
  lexiconMaterialStorefrontCaption,
  lexiconMaterialStorefrontWarnings,
  MAX_HOME_LEXICON_MATERIALS,
  MIN_HOME_LEXICON_MATERIALS,
} from "@/lib/content/home-lexicon-section";
import { resolveHomeSectionVisibility } from "@/lib/content/home-sections";

export type HomeEditProductOption = {
  id: string;
  title: string;
  slug: string;
  image?: string | null;
  category?: string;
};

export type HomeArchiveCollectionOption = {
  id: string;
  title: string;
  slug: string;
  image?: string | null;
};

export type MaterialDraft = {
  id: string;
  name: string;
  category: string;
  description: string;
  properties: string;
  image: string;
  imageAlt: string;
  /** UI-only — lifted so save remounts do not slam rows shut. */
  panelOpen: boolean;
};

type HomeLocaleDraft = {
  title: string;
  eyebrow: string;
  body: string;
  ctaLabel: string;
  heroImageAlt: string;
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
};

export type HomePageEditorSectionsProps = {
  content: EditablePageContent;
  draft: HomeLocaleDraft;
  /** Active admin locale — AdminHref picker shows `/pt/…` detail lines. */
  activeLocale: string;
  updateField: <K extends keyof HomeLocaleDraft>(key: K, value: HomeLocaleDraft[K]) => void;
  updateMaterial: (index: number, key: keyof MaterialDraft, value: string) => void;
  setMaterialPanelOpen: (index: number, open: boolean) => void;
  setMaterials: (materials: MaterialDraft[]) => void;
  createMaterial: () => MaterialDraft;
  editProductIds: string[];
  setEditProductIds: Dispatch<SetStateAction<string[]>>;
  finalCtaProductIds: string[];
  setFinalCtaProductIds: Dispatch<SetStateAction<string[]>>;
  productOptions: HomeEditProductOption[];
  archiveCollectionIds: string[];
  setArchiveCollectionIds: Dispatch<SetStateAction<string[]>>;
  collectionOptions: HomeArchiveCollectionOption[];
  contactEnabled: boolean;
  setContactEnabled: Dispatch<SetStateAction<boolean>>;
  contactLabelError?: string;
  contactLabelErrorId?: string;
  onContactLabelEdit?: () => void;
  contactEmailError?: string;
  contactEmailErrorId?: string;
  contactEmailFieldProps?: {
    id?: string;
    "aria-invalid"?: true | undefined;
    "aria-errormessage"?: string | undefined;
    onInput?: () => void;
  };
  finalCtaForcedOpen?: boolean;
  sectionOpen: HomeSectionOpenMap;
  onSectionOpenChange: (section: HomeSectionCardKey, open: boolean) => void;
};

export type HomeSectionCardKey = "hero" | "archive" | "edit" | "material" | "manifesto" | "finalCta";

export type HomeSectionOpenMap = Record<HomeSectionCardKey, boolean>;

export const INITIAL_HOME_SECTION_OPEN: HomeSectionOpenMap = {
  hero: true,
  archive: false,
  edit: false,
  material: false,
  manifesto: false,
  finalCta: false,
};

function HomeLexiconMaterialFields({
  material,
  index,
  updateMaterial,
}: {
  material: MaterialDraft;
  index: number;
  updateMaterial: (index: number, key: keyof MaterialDraft, value: string) => void;
}) {
  const warnings = lexiconMaterialStorefrontWarnings(material);
  const imageIds = useAdminFieldIds();

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 md:grid-cols-2">
        <AdminTextField
          label="Name"
          value={material.name}
          onChange={(event) => updateMaterial(index, "name", event.target.value)}
          warning={warnings.name}
        />
        <AdminTextField
          label="Category"
          value={material.category}
          onChange={(event) => updateMaterial(index, "category", event.target.value)}
        />
      </div>
      <AdminRichTextField
        label="Description"
        value={material.description}
        onChange={(value) => updateMaterial(index, "description", value)}
        warning={warnings.description}
      />
      <AdminTextField
        label="Properties (comma-separated, up to 3)"
        value={material.properties}
        onChange={(event) => updateMaterial(index, "properties", event.target.value)}
        placeholder="Recycled, Hypoallergenic, Handmade"
      />
      <AdminFieldShell
        label="Image"
        help={<AdminHelp>Shared across languages. Required for the specimen to appear on the site.</AdminHelp>}
        warning={warnings.image}
        warningId={imageIds.warningId}
        controlId={imageIds.controlId}
      >
        <input type="hidden" name={`material${index + 1}Image`} value={material.image} readOnly />
        <ImageFileField
          fieldId={imageIds.controlId}
          name={`material${index + 1}ImageFile`}
          currentImageUrl={material.image || undefined}
          currentImageAlt={material.imageAlt || material.name || `Material ${index + 1}`}
          currentImageLabel="Current image"
          removeFieldName={`removeMaterial${index + 1}Image`}
          aria-invalid={Boolean(warnings.image) || undefined}
        />
      </AdminFieldShell>
      <AdminTextField
        label="Image alt text"
        value={material.imageAlt}
        onChange={(event) => updateMaterial(index, "imageAlt", event.target.value)}
        help={<AdminHelp>Describes this specimen photo for screen readers in the active language.</AdminHelp>}
        placeholder="e.g. Irregular freshwater pearl close-up"
      />
    </div>
  );
}

/**
 * Home admin mirrors storefront order: Hero → Archive → Product showcase → Material → Manifesto → Final CTA.
 */
export function HomePageEditorSections({
  content,
  draft,
  activeLocale,
  updateField,
  updateMaterial,
  setMaterials,
  createMaterial,
  editProductIds,
  setEditProductIds,
  finalCtaProductIds,
  setFinalCtaProductIds,
  productOptions,
  archiveCollectionIds,
  setArchiveCollectionIds,
  collectionOptions,
  contactEnabled,
  setContactEnabled,
  contactLabelError,
  contactLabelErrorId,
  onContactLabelEdit,
  contactEmailError,
  contactEmailErrorId,
  contactEmailFieldProps,
  finalCtaForcedOpen = false,
  sectionOpen,
  onSectionOpenChange,
}: HomePageEditorSectionsProps) {
  const [visibility, setVisibility] = useState(() => resolveHomeSectionVisibility(content));
  const finalCtaOpen = Boolean(contactEmailError || contactLabelError || finalCtaForcedOpen) || sectionOpen.finalCta;

  function setSection(key: HomeSectionKey, enabled: boolean) {
    setVisibility((current) => ({ ...current, [key]: enabled }));
  }

  const collectionNames = archiveCollectionIds
    .map((id) => collectionOptions.find((collection) => collection.id === id)?.title)
    .filter(Boolean)
    .join(", ");
  const productNames = editProductIds
    .map((id) => productOptions.find((product) => product.id === id)?.title)
    .filter(Boolean)
    .join(", ");

  return (
    <div className="grid gap-4" data-component="HomePageEditorSections">
      <AdminSectionCard
        icon={PanelTop}
        title="Hero"
        collapsible
        open={sectionOpen.hero}
        onOpenChange={(open) => onSectionOpenChange("hero", open)}
        off={!visibility.hero}
        summary={draft.title}
        switchSlot={
          <HomeSectionVisibilitySwitch
            section={HOME_SECTION_CONTROLS[0]}
            checked={visibility.hero}
            onChange={(enabled) => setSection("hero", enabled)}
          />
        }
      >
        <div className="adm-pe-fields">
          <AdminTextField
            label="Hero headline"
            value={draft.title}
            onChange={(event) => updateField("title", event.target.value)}
          />
          <AdminTextField
            label="Eyebrow"
            value={draft.eyebrow}
            onChange={(event) => updateField("eyebrow", event.target.value)}
          />
          <AdminRichTextField
            label="Hero description"
            value={draft.body}
            onChange={(value) => updateField("body", value)}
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
                Shared across languages — store locale-free (`/shop`). Typing `/pt/shop` is accepted and saved as
                `/shop`; the storefront prefixes the active language.
              </AdminHelp>
            }
            name="ctaHref"
            locale={activeLocale}
            defaultValue={content.ctaHref ?? ""}
            placeholder="/products/…"
          />
        </div>
      </AdminSectionCard>

      <AdminSectionCard
        icon={LayoutGrid}
        title="Featured collections"
        collapsible
        open={sectionOpen.archive}
        onOpenChange={(open) => onSectionOpenChange("archive", open)}
        off={!visibility.archive}
        summary={collectionNames}
        switchSlot={
          <HomeSectionVisibilitySwitch
            section={HOME_SECTION_CONTROLS[1]}
            checked={visibility.archive}
            onChange={(enabled) => setSection("archive", enabled)}
          />
        }
      >
        <div className="grid gap-4">
          <AdminTextField
            label="Archive background label"
            help={<AdminHelp>Huge background word behind the collection cards (default: RECORDED).</AdminHelp>}
            value={draft.archiveSectionLabel}
            onChange={(event) => updateField("archiveSectionLabel", event.target.value)}
            placeholder="Recorded"
          />
          <AdminOrderedList
            label="Collections"
            help={
              <AdminHelp>
                At least one slot. Leave empty to show the newest published collection. Add more and drag to reorder.
              </AdminHelp>
            }
            items={archiveCollectionIds}
            onChange={setArchiveCollectionIds}
            getKey={(_, index) => `archive-collection-${index}`}
            getSummary={(collectionId) => {
              const collection = collectionOptions.find((item) => item.id === collectionId);
              return {
                title: collection?.title || collectionId || "Newest published (default)",
                detail: collection ? `/${collection.slug}` : "",
                thumbnail: collection?.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={collection.image} alt="" />
                ) : undefined,
              };
            }}
            minItems={1}
            createItem={() => ""}
            addLabel="Add collection"
            renderItem={(collectionId, { index }) => (
              <AdminSelectField
                label={`Collection ${index + 1}`}
                name="archiveCollectionIds"
                value={collectionId}
                onChange={(event) =>
                  setArchiveCollectionIds((current) =>
                    current.map((id, slot) => (slot === index ? event.target.value : id)),
                  )
                }
              >
                <option value="">Newest published (default)</option>
                {collectionOptions.map((option) => (
                  <option
                    key={option.id}
                    value={option.id}
                    disabled={option.id !== collectionId && archiveCollectionIds.includes(option.id)}
                  >
                    {option.title} · /{option.slug}
                  </option>
                ))}
              </AdminSelectField>
            )}
          />
        </div>
      </AdminSectionCard>

      <AdminSectionCard
        icon={ShoppingBag}
        title="Product showcase"
        collapsible
        open={sectionOpen.edit}
        onOpenChange={(open) => onSectionOpenChange("edit", open)}
        off={!visibility.edit}
        summary={productNames || draft.editSectionTitle}
        switchSlot={
          <HomeSectionVisibilitySwitch
            section={HOME_SECTION_CONTROLS[2]}
            checked={visibility.edit}
            onChange={(enabled) => setSection("edit", enabled)}
          />
        }
      >
        <div className="grid gap-4">
          <div className="adm-pe-fields">
            <AdminTextField
              label="Eyebrow"
              help={<AdminHelp>Small red label above the showcase headline.</AdminHelp>}
              value={draft.editSectionEyebrow}
              onChange={(event) => updateField("editSectionEyebrow", event.target.value)}
              placeholder="A few to start with"
            />
            <AdminTextField
              label="Showcase title"
              value={draft.editSectionTitle}
              onChange={(event) => updateField("editSectionTitle", event.target.value)}
              placeholder="The Edit"
            />
            <AdminTextField
              label="View all label"
              help={<AdminHelp>Link under the product grid to the shop.</AdminHelp>}
              value={draft.editSectionViewAllLabel}
              onChange={(event) => updateField("editSectionViewAllLabel", event.target.value)}
              placeholder="View all products"
            />
          </div>
          <AdminRichTextField
            label="Showcase description"
            value={draft.editSectionBody}
            onChange={(value) => updateField("editSectionBody", value)}
            placeholder="Four pieces, four sides of Synarava."
          />
          <AdminOrderedList
            label="Products"
            help={<AdminHelp>Four published products, left to right on the site. Drag to reorder.</AdminHelp>}
            items={editProductIds}
            onChange={setEditProductIds}
            getKey={(_, index) => `edit-product-${index}`}
            getSummary={(productId) => {
              const product = productOptions.find((item) => item.id === productId);
              return {
                title: product?.title || productId || "Choose a product",
                detail: product?.category || (product ? `/${product.slug}` : ""),
                thumbnail: product?.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={product.image} alt="" />
                ) : undefined,
              };
            }}
            minItems={4}
            maxItems={4}
            renderItem={(productId, { index }) => (
              <AdminSelectField
                label={`Product ${index + 1}`}
                name={`editProductId${index + 1}`}
                value={productId}
                onChange={(event) =>
                  setEditProductIds((current) =>
                    current.map((id, slot) => (slot === index ? event.target.value : id)),
                  )
                }
              >
                <option value="">Choose a product</option>
                {productOptions.map((option) => (
                  <option
                    key={option.id}
                    value={option.id}
                    disabled={option.id !== productId && editProductIds.includes(option.id)}
                  >
                    {option.title} · /{option.slug}
                  </option>
                ))}
              </AdminSelectField>
            )}
          />
        </div>
      </AdminSectionCard>

      <AdminSectionCard
        icon={Gem}
        title="Material lexicon"
        collapsible
        open={sectionOpen.material}
        onOpenChange={(open) => onSectionOpenChange("material", open)}
        off={!visibility.material}
        summary={`${draft.materials.length} material${draft.materials.length === 1 ? "" : "s"}`}
        switchSlot={
          <HomeSectionVisibilitySwitch
            section={HOME_SECTION_CONTROLS[3]}
            checked={visibility.material}
            onChange={(enabled) => setSection("material", enabled)}
          />
        }
      >
        <div className="grid gap-4">
          <div className="adm-pe-fields">
            <AdminTextField
              label="Material eyebrow"
              value={draft.materialSectionEyebrow}
              onChange={(event) => updateField("materialSectionEyebrow", event.target.value)}
              placeholder="Material glossary / scroll to turn"
            />
            <AdminTextField
              label="Material section title"
              value={draft.materialSectionTitle}
              onChange={(event) => updateField("materialSectionTitle", event.target.value)}
              placeholder="Lexicon"
            />
            <AdminTextField
              label="Material note label"
              value={draft.materialSectionNoteLabel}
              onChange={(event) => updateField("materialSectionNoteLabel", event.target.value)}
              placeholder="Material notes"
            />
          </div>
          <AdminOrderedList
            label="Materials"
            help={
              <AdminHelp>
                At least two for the scroll carousel (max {MAX_HOME_LEXICON_MATERIALS}). Name, description, and
                image are required for a specimen to appear — incomplete rows stay orange until filled. Images are
                shared across languages. Drag to reorder.
              </AdminHelp>
            }
            items={draft.materials}
            onChange={setMaterials}
            getKey={(material) => material.id}
            getSummary={(material, index) => ({
              title: material.name.trim() || `Material ${String(index + 1).padStart(2, "0")}`,
              detail: material.category.trim() || undefined,
              thumbnail: material.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={material.image} alt="" />
              ) : undefined,
            })}
            minItems={MIN_HOME_LEXICON_MATERIALS}
            maxItems={MAX_HOME_LEXICON_MATERIALS}
            createItem={createMaterial}
            addLabel="Add material"
            getError={(material) => Boolean(lexiconMaterialStorefrontCaption(material))}
            renderItem={(material, { index }) => (
              <HomeLexiconMaterialFields
                material={material}
                index={index}
                updateMaterial={updateMaterial}
              />
            )}
          />
        </div>
      </AdminSectionCard>

      <AdminSectionCard
        icon={Quote}
        title="Manifesto"
        collapsible
        open={sectionOpen.manifesto}
        onOpenChange={(open) => onSectionOpenChange("manifesto", open)}
        off={!visibility.manifesto}
        summary={draft.quote}
        switchSlot={
          <HomeSectionVisibilitySwitch
            section={HOME_SECTION_CONTROLS[4]}
            checked={visibility.manifesto}
            onChange={(enabled) => setSection("manifesto", enabled)}
          />
        }
      >
        <div className="grid gap-4">
          <AdminRichTextField
            label="Manifesto quote"
            help={<AdminHelp>Leave blank to use the site default quote.</AdminHelp>}
            value={draft.quote}
            onChange={(value) => updateField("quote", value)}
          />
          <div className="adm-pe-fields">
            <AdminTextField
              label="Manifesto label"
              value={draft.manifestoSectionLabel}
              onChange={(event) => updateField("manifestoSectionLabel", event.target.value)}
              placeholder="A principle to keep"
            />
            <AdminTextField
              label="Manifesto attribution"
              value={draft.manifestoSectionAttribution}
              onChange={(event) => updateField("manifestoSectionAttribution", event.target.value)}
              placeholder="The Synarava Manifesto // Vol 1."
            />
          </div>
        </div>
      </AdminSectionCard>

      <AdminSectionCard
        icon={Megaphone}
        title="Final call to action"
        collapsible
        open={finalCtaOpen}
        onOpenChange={(open) => onSectionOpenChange("finalCta", open)}
        off={!visibility.finalCta}
        summary={draft.secondaryTitle}
        switchSlot={
          <HomeSectionVisibilitySwitch
            section={HOME_SECTION_CONTROLS[5]}
            checked={visibility.finalCta}
            onChange={(enabled) => setSection("finalCta", enabled)}
          />
        }
      >
        <div className="grid gap-4">
          <div className="adm-pe-fields">
            <AdminTextField
              label="Final CTA headline"
              help={<AdminHelp>Leave blank for the site default headline.</AdminHelp>}
              value={draft.secondaryTitle}
              onChange={(event) => updateField("secondaryTitle", event.target.value)}
              placeholder="Choose the piece that remembers you."
            />
            <AdminRichTextField
              label="Final CTA introduction"
              help={<AdminHelp>Leave blank for the site default introduction.</AdminHelp>}
              value={draft.secondaryBody}
              onChange={(value) => updateField("secondaryBody", value)}
              placeholder="The final choice is instinctive."
            />
            <AdminTextField
              label="Final CTA label"
              help={<AdminHelp>Leave blank for “Enter the collection”.</AdminHelp>}
              value={draft.finalCtaLabel}
              onChange={(event) => updateField("finalCtaLabel", event.target.value)}
              placeholder="Enter the collection"
            />
            <AdminHrefField
              label="Final CTA href"
              help={
                <AdminHelp>
                  Shared across languages — locale-free path (`/shop`). `/pt/shop` is accepted and normalized. Empty
                  falls back to /shop.
                </AdminHelp>
              }
              name="finalCtaHref"
              locale={activeLocale}
              defaultValue={content.finalCtaHref ?? content.ctaHref ?? ""}
              placeholder="/shop"
            />
            <AdminTextField
              label="Secondary CTA label"
              help={<AdminHelp>Leave blank for the storefront default (“About us” / localized equivalent).</AdminHelp>}
              value={draft.finalSecondaryCtaLabel}
              onChange={(event) => updateField("finalSecondaryCtaLabel", event.target.value)}
              placeholder="About us"
            />
            <AdminHrefField
              label="Secondary CTA href"
              help={
                <AdminHelp>
                  Path without or with a language prefix (`/about` or `/pt/about`) — saved locale-free. Empty falls
                  back to /about.
                </AdminHelp>
              }
              name="_uiFinalSecondaryCtaHref"
              locale={activeLocale}
              value={draft.finalSecondaryCtaHref}
              onValueChange={(href) => updateField("finalSecondaryCtaHref", href)}
              placeholder="/about"
            />
          </div>
          <AdminOrderedList
            label="Collage photos"
            help={
              <AdminHelp>
                Exactly four product images for the cubist collage on the storefront. Drag to reorder. Empty slots fall back to Featured collections imagery.
              </AdminHelp>
            }
            items={finalCtaProductIds}
            onChange={setFinalCtaProductIds}
            getKey={(_, index) => `final-cta-product-${index}`}
            getSummary={(productId) => {
              const product = productOptions.find((item) => item.id === productId);
              return {
                title: product?.title || productId || "Choose a product",
                detail: product?.category || (product ? `/${product.slug}` : ""),
                thumbnail: product?.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={product.image} alt="" />
                ) : undefined,
              };
            }}
            minItems={4}
            maxItems={4}
            renderItem={(productId, { index }) => (
              <AdminSelectField
                label={`Photo ${index + 1}`}
                name={`finalCtaProductId${index + 1}`}
                value={productId}
                onChange={(event) =>
                  setFinalCtaProductIds((current) =>
                    current.map((id, slot) => (slot === index ? event.target.value : id)),
                  )
                }
              >
                <option value="">Choose a product</option>
                {productOptions.map((option) => (
                  <option
                    key={option.id}
                    value={option.id}
                    disabled={option.id !== productId && finalCtaProductIds.includes(option.id)}
                  >
                    {option.title} · /{option.slug}
                  </option>
                ))}
              </AdminSelectField>
            )}
          />
          <AdminTextField
            label="Closing statement"
            help={
              <AdminHelp>
                Short line at the bottom of this Final CTA block (not the site-wide footer). Leave blank for the storefront default.
              </AdminHelp>
            }
            value={draft.finalFooterTitle}
            onChange={(event) => updateField("finalFooterTitle", event.target.value)}
            placeholder={"Objects shaped slowly,\nkept for a lifetime."}
          />
          <AdminCheckboxField
            name="finalContactEnabled"
            value="1"
            checked={contactEnabled}
            onChange={(event) => setContactEnabled(event.target.checked)}
            label="Include contact email"
          >
            {contactEnabled ? (
              <div className="adm-pe-fields">
                <AdminTextField
                  label="Contact link label"
                  required
                  error={contactLabelError}
                  errorId={contactLabelErrorId}
                  help={
                    <AdminHelp>
                      Visible text for the mailto link. Required when contact email is enabled.
                    </AdminHelp>
                  }
                  value={draft.finalContactLabel}
                  onChange={(event) => {
                    updateField("finalContactLabel", event.target.value);
                    onContactLabelEdit?.();
                  }}
                />
                <AdminTextField
                  label="Contact email"
                  name="finalContactEmail"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  required
                  defaultValue={content.finalContactEmail ?? ""}
                  error={contactEmailError}
                  errorId={contactEmailErrorId}
                  data-validation-message="Enter a valid email address."
                  {...contactEmailFieldProps}
                  help={
                    <AdminHelp>
                      Shared across languages. Required when contact email is enabled.
                    </AdminHelp>
                  }
                />
              </div>
            ) : null}
          </AdminCheckboxField>
        </div>
      </AdminSectionCard>
    </div>
  );
}
