"use client";
/* eslint-disable no-restricted-syntax -- legacy admin form still uses raw/hidden inputs; migrate to synarava-cms in a dedicated PR */

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Trash2 } from "lucide-react";

import {
  deleteCollectionAction,
  saveCollectionAction,
  type CollectionActionState,
} from "@/app/admin/actions/collections";
import { AdminConfirmModal } from "@/components/admin/shared/admin-confirm-modal";
import { scrollAdminFieldIntoView } from "@/components/admin/shared/scroll-admin-field";
import { submitFormAfterConfirmClose } from "@/components/admin/shared/submit-after-confirm";
import { useCollectionFormValidation } from "@/components/admin/collections/use-collection-form-validation";
import { useUnsavedLeaveGuard } from "@/components/admin/products/use-unsaved-leave-guard";
import { AdminButton, AdminIconButton, AdminStatusBadge, SyncConflictIndicator } from "@/components/synarava-cms";
import { useAdminToast } from "@/components/admin/shared/admin-toast";
import { useSyncedState } from "@/components/admin/shared/use-synced-state";
import {
  filterCollectionSignalsForView,
  type CollectionConflictViewScope,
} from "@/components/admin/collections/collection-conflict-view";
import { CollectionConflictWorkspace } from "@/components/admin/collections/collection-conflict-adapter";
import {
  CollectionFields,
  CollectionLocaleProvider,
  useCollectionLocaleConflictChrome,
} from "@/components/admin/collections/collection-fields";
import { CollectionEditorShell } from "@/components/admin/collections/collection-editor-shell";
import {
  collectionLocaleSignals,
  collectionToDraft,
  dirtyCollectionLocales,
  generateCollectionCode,
} from "@/components/admin/collections/collection-helpers";
import type { AdminCollection, CollectionDraft, CollectionLocaleDraft } from "@/components/admin/collections/collection-types";
import {
  conflictLocalesFromCommerce,
  contentLocalesFromTranslationMap,
  PRESENCE_LOCALE_CONFLICT_HINT,
} from "@/components/admin/products/commerce-conflict-section";
import { productConflictBadgeCount } from "@/lib/sync/badge-count";
import type { AdminTranslationLocale } from "@/lib/i18n/admin-translation-locales";
import type { CatalogConflictSignals } from "@/lib/shopify/catalog-conflict-signals";

const initialState: CollectionActionState = {};
const EMPTY_SIGNALS: CatalogConflictSignals = {
  state: "stale",
  totalCount: 0,
  checkedAt: null,
  products: {},
  recentlyUpdatedProducts: {},
};
const SOURCE_LOCALE = "en";

function CollectionLocaleConflictTrailing({
  collectionId,
  signals,
  onOpen,
}: {
  collectionId: string;
  signals: CatalogConflictSignals;
  onOpen: (locale: string) => void;
}) {
  const { locale, activeLabel } = useCollectionLocaleConflictChrome();
  const count = productConflictBadgeCount(
    filterCollectionSignalsForView(signals, {
      kind: "collectionLocale",
      collectionId,
      locale,
    }).products[collectionId],
  );
  return (
    <SyncConflictIndicator
      checkIconOnly
      label={`${activeLabel} (all sections)`}
      count={count}
      onOpen={() => onOpen(locale)}
    />
  );
}

/** Says "In sync" only when a Shopify check really backs it. */
function CollectionShopifyBadge({ linked, checked }: { linked: boolean; checked: boolean }) {
  if (!linked) return <AdminStatusBadge tone="pending">Only in Synarava</AdminStatusBadge>;
  if (!checked) return <AdminStatusBadge tone="pending">Not checked with Shopify</AdminStatusBadge>;
  return <AdminStatusBadge tone="published">In sync</AdminStatusBadge>;
}

function DeleteCollectionForm({
  collectionId,
  collectionSlug,
  onDeleted,
}: {
  collectionId: string;
  collectionSlug: string;
  onDeleted?: (collectionId: string) => void;
}) {
  const [state, setState] = useState<CollectionActionState>(initialState);
  const [isPending, startTransition] = useTransition();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const { pushToast } = useAdminToast();

  async function handleDelete(formData: FormData) {
    startTransition(async () => {
      const nextState = await deleteCollectionAction(initialState, formData);
      setState(nextState);
      setConfirmOpen(false);
      if (nextState.error) pushToast({ message: nextState.error, tone: "error" });
      if (nextState.success) pushToast({ message: nextState.success, tone: "success" });
      if (nextState.deletedCollectionId) {
        onDeleted?.(nextState.deletedCollectionId);
      }
    });
  }

  return (
    <>
      <AdminIconButton
        label="Delete collection"
        tooltip="Permanently delete this collection. Products stay in the catalog but lose this assignment."
        tone="danger"
        disabled={isPending}
        onClick={() => setConfirmOpen(true)}
      >
        <Trash2 className="size-3.5" strokeWidth={2} aria-hidden="true" />
      </AdminIconButton>
      <AdminConfirmModal
        open={confirmOpen}
        title={`Permanently delete ${collectionSlug}`}
        description="This permanently removes the collection and its sections. Products are not deleted, but they lose this collection assignment, which affects collection pages and site filters. Prefer Archive unless you are certain."
        confirmLabel="Delete permanently"
        tone="danger"
        pending={isPending}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => {
          const formData = new FormData();
          formData.set("collectionId", collectionId);
          formData.set("collectionSlug", collectionSlug);
          void handleDelete(formData);
        }}
      />
    </>
  );
}

export function EditCollectionForm({
  collection,
  translationLocales = [{ code: "pt", label: "Português" }],
  initialConflictSignals = EMPTY_SIGNALS,
  shopifyChecked = false,
  onUpdated,
  onDeleted,
}: {
  collection: AdminCollection;
  translationLocales?: AdminTranslationLocale[];
  initialConflictSignals?: CatalogConflictSignals;
  /** Shopify values for this collection were loaded at least once. */
  shopifyChecked?: boolean;
  onUpdated?: (collection: AdminCollection) => void;
  onDeleted?: (collectionId: string) => void;
}) {
  const [state, setState] = useState<CollectionActionState>(initialState);
  const [isPending, startTransition] = useTransition();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [conflictListOpen, setConflictListOpen] = useState(false);
  const [conflictViewScope, setConflictViewScope] = useState<CollectionConflictViewScope>({
    kind: "collection",
    collectionId: collection.id,
  });
  const localeCodes = translationLocales.map((locale) => locale.code);
  const [seenCollection, setSeenCollection] = useState(collection);
  const [baseline, setBaseline] = useState<CollectionDraft>(() => collectionToDraft(collection, localeCodes));
  const [draft, setDraft] = useState<CollectionDraft>(baseline);
  const [imageChanged, setImageChanged] = useState(false);
  const dirtyLocales = dirtyCollectionLocales(draft, baseline);
  const isDirty = imageChanged || dirtyLocales.size > 0;
  // Fresh server values (Resolve, Shopify check) replace the form only while nothing is being edited.
  if (seenCollection !== collection) {
    const serverDraft = collectionToDraft(collection, localeCodes);
    setSeenCollection(collection);
    setBaseline(serverDraft);
    if (dirtyLocales.size === 0) setDraft(serverDraft);
  }
  const formRef = useRef<HTMLFormElement>(null);
  const validation = useCollectionFormValidation(formRef);
  const fileInputKey = collection.heroImageUrl ?? collection.id;
  const { pushToast } = useAdminToast();
  const { leaveModal } = useUnsavedLeaveGuard(isDirty);
  const [codeLocked, setCodeLocked] = useState(Boolean(collection.code?.trim()));
  const [conflictSignals, setConflictSignals] = useSyncedState(initialConflictSignals);
  const collectionConflict = conflictSignals.products[collection.id];
  const entityConflictCount = productConflictBadgeCount(collectionConflict);
  const localeTabs = [{ code: SOURCE_LOCALE, label: "English" }, ...translationLocales];
  const presenceSignal = Boolean(collectionConflict?.presence);
  const conflictLocales = conflictLocalesFromCommerce({
    localeCodes: localeTabs.map((tab) => tab.code),
    conflictSections: new Set(),
    sharedSignal: collectionConflict?.shared,
    presenceSignal,
    contentLocales: contentLocalesFromTranslationMap(draft.translations),
    localeSignals: collectionConflict?.locales,
    baseLocale: SOURCE_LOCALE,
  });
  const conflictHint = presenceSignal ? PRESENCE_LOCALE_CONFLICT_HINT : undefined;

  const [scopedCollectionId, setScopedCollectionId] = useState(collection.id);
  if (collection.id !== scopedCollectionId) {
    setScopedCollectionId(collection.id);
    setConflictViewScope({ kind: "collection", collectionId: collection.id });
  }

  useEffect(() => {
    function openFieldForHash() {
      const fieldId = window.location.hash.slice(1);
      if (!fieldId) return;
      window.requestAnimationFrame(() => scrollAdminFieldIntoView(fieldId));
    }

    openFieldForHash();
    window.addEventListener("hashchange", openFieldForHash);
    return () => window.removeEventListener("hashchange", openFieldForHash);
  }, []);

  async function formAction(formData: FormData) {
    startTransition(async () => {
      const nextState = await saveCollectionAction(initialState, formData);
      setState(nextState);
      setConfirmOpen(false);
      // The browser clears the file input after a form action, saved or not.
      setImageChanged(false);
      validation.showFieldErrors(nextState.fieldErrors ?? {});
      if (nextState.error) pushToast({ message: nextState.error, tone: "error" });
      if (nextState.success) pushToast({ message: nextState.success, tone: "success" });
      if (nextState.collection) {
        const saved = collectionToDraft(nextState.collection, localeCodes);
        setBaseline(saved);
        // Keep anything typed while the save was running.
        setDraft((current) => (current === draft ? saved : current));
        onUpdated?.(nextState.collection);
      }
    });
  }

  function updateDraft<K extends keyof CollectionDraft>(key: K, value: CollectionDraft[K]) {
    setDraft((current) => {
      const next = { ...current, [key]: value };
      if (key === "name" && !codeLocked) {
        next.code = generateCollectionCode(String(value));
      }
      if (key === "code") {
        const normalizedValue = String(value).trim();
        if (!normalizedValue) {
          next.code = generateCollectionCode(current.name);
        }
      }
      return next;
    });
  }

  function updateDraftTranslation<K extends keyof CollectionLocaleDraft>(locale: string, key: K, value: CollectionLocaleDraft[K]) {
    setDraft((current) => ({
      ...current,
      translations: { ...current.translations, [locale]: { ...current.translations[locale], [key]: value } },
    }));
  }

  function openConflicts(scope: CollectionConflictViewScope) {
    if (isDirty || isPending) {
      pushToast({ message: "Save your changes before resolving conflicts.", tone: "info" });
      return;
    }
    setConflictViewScope(scope);
    setConflictListOpen(true);
  }

  const productCount = collection._count?.products ?? 0;

  return (
    <>
      <CollectionLocaleProvider
        recordId={collection.id}
        draft={draft}
        translationLocales={translationLocales}
        fieldErrors={validation.fieldErrors}
      >
        <form ref={formRef} action={formAction} noValidate className="grid gap-4 adm-glass adm-pe">
          <input type="hidden" name="collectionId" value={collection.id} />
          <input type="hidden" name="existingHeroImageUrl" value={collection.heroImageUrl ?? ""} />
          <CollectionEditorShell
            name={collection.name}
            slug={collection.slug}
            photoUrl={collection.heroImageUrl}
            workflowState={baseline.workflowState}
            pending={isPending}
            dirty={isDirty}
            onSave={() => validation.requestConfirm(() => setConfirmOpen(true))}
            error={state.fieldErrors ? undefined : state.error}
            status={entityConflictCount > 0 ? (
              <AdminButton
                variant="secondary"
                data-attention="true"
                disabled={isPending}
                onClick={() => openConflicts({ kind: "collection", collectionId: collection.id })}
              >
                Resolve {entityConflictCount} conflict{entityConflictCount === 1 ? "" : "s"}
              </AdminButton>
            ) : (
              <CollectionShopifyBadge
                linked={Boolean(collection.shopifyCollectionId)}
                checked={shopifyChecked && conflictSignals.state !== "failed" && conflictSignals.state !== "unknown"}
              />
            )}
            actions={(
              <DeleteCollectionForm
                collectionId={collection.id}
                collectionSlug={collection.slug}
                onDeleted={onDeleted}
              />
            )}
            locales={{
              progress: Object.fromEntries(
                collectionLocaleSignals(collection, translationLocales).map(({ code, percent }) => [code, percent]),
              ),
              dirtyLocales,
              conflictLocales,
              conflictHint,
              trailing: entityConflictCount > 0 ? (
                <CollectionLocaleConflictTrailing
                  collectionId={collection.id}
                  signals={conflictSignals}
                  onOpen={(locale) => openConflicts({ kind: "collectionLocale", collectionId: collection.id, locale })}
                />
              ) : null,
            }}
            aside={(
              <>
                {productCount} product{productCount === 1 ? "" : "s"} ·{" "}
                <Link href={`/admin/products?collection=${collection.id}&sort=collection-priority`}>
                  Open in Catalog
                </Link>
              </>
            )}
          >
            <CollectionFields
              draft={draft}
              onChange={(key, value) => {
                if (key === "code") setCodeLocked(Boolean(String(value).trim()));
                updateDraft(key, value);
              }}
              onChangeTranslation={updateDraftTranslation}
              fieldErrors={validation.fieldErrors}
              onFieldEdit={validation.clearFieldError}
              onImageEdit={setImageChanged}
              currentHeroImageUrl={collection.heroImageUrl}
              currentHeroImageLabel={collection.name}
              fileInputKey={fileInputKey}
              translationLocales={translationLocales}
            />
          </CollectionEditorShell>
        </form>
      </CollectionLocaleProvider>
      {leaveModal}
      <AdminConfirmModal
        open={confirmOpen}
        title={`Save ${collection.name}`}
        description={
          draft.workflowState === "DRAFT"
            ? "This writes collection content and publishing state. Saving as Draft hides the collection and moves its live member products to Draft locally (Shopify commerce status unchanged)."
            : "This writes collection content and publishing state to the database. If the collection is Published, the public collection page and filters can update immediately. Publishing the collection does not auto-publish its products."
        }
        confirmLabel="Save collection"
        pending={isPending}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => submitFormAfterConfirmClose(formRef.current, () => setConfirmOpen(false))}
      />
      <CollectionConflictWorkspace
        open={conflictListOpen}
        onClose={() => setConflictListOpen(false)}
        signals={conflictSignals}
        onSignalsChange={setConflictSignals}
        items={[{ id: collection.id, name: collection.name, slug: collection.slug }]}
        focusedId={collection.id}
        viewScope={conflictViewScope}
        formBlocked={isDirty || isPending}
        onToast={(message, tone) => pushToast({ message, tone })}
      />
    </>
  );
}
