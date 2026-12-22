"use client";

import { useMemo, useState, useTransition } from "react";
import { Download, Upload, X } from "lucide-react";

import {
  addLanguageAction,
  deleteLanguageDataAction,
  exportLanguageAction,
  hideLanguageAction,
  importLanguageAction,
  previewImportLanguageAction,
  publishLanguageAction,
  restoreLanguageAction,
} from "@/app/admin/actions/languages";
import { useAdminToast } from "@/components/admin/shared/admin-toast";
import {
  AdminButton,
  AdminCheckboxControl,
  AdminConfirmModal,
  AdminImmediateFileButton,
  AdminModal,
  AdminStatusBadge,
  AdminTextField,
} from "@/components/synarava-cms";
import type { LanguageBundle, LanguageBundleImportPreview } from "@/lib/i18n/language-bundle";
import {
  LOCALE_DELETE_RETENTION_DAYS,
  localeLifecycleState,
  retentionDaysElapsed,
  type LocaleLifecycleState,
} from "@/lib/i18n/storefront-locale-status";
import type { StorefrontLocaleRecord } from "@/lib/i18n/storefront-locale-registry";

const EMPTY_DRAFT = {
  code: "",
  routeSegment: "",
  shopifyLocale: "",
  intlLocale: "",
  name: "",
  nativeName: "",
};

const PUBLISH_CONFIRM = "Язык станет виден покупателям";

function downloadBundle(bundle: LanguageBundle) {
  const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `synarava-language-${bundle.locale}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}

function statusTone(state: LocaleLifecycleState) {
  if (state === "published") return "published" as const;
  if (state === "draft") return "draft" as const;
  if (state === "retired") return "archived" as const;
  return "error" as const;
}

export function LanguagesPanel({
  locales,
  duplicateSegments,
  sourceViolation,
  hasWriteLocales,
}: {
  locales: StorefrontLocaleRecord[];
  duplicateSegments: string[];
  sourceViolation: string | null;
  hasWriteLocales: boolean;
}) {
  const { pushToast } = useAdminToast();
  const [pending, startTransition] = useTransition();
  const [exportChecksums, setExportChecksums] = useState<Record<string, string>>({});
  const [typedCodes, setTypedCodes] = useState<Record<string, string>>({});
  const [showRetired, setShowRetired] = useState(false);
  const [importPreview, setImportPreview] = useState<LanguageBundleImportPreview | null>(null);
  const [pendingBundle, setPendingBundle] = useState<LanguageBundle | null>(null);
  const [confirmImport, setConfirmImport] = useState(false);
  const [publishCode, setPublishCode] = useState<string | null>(null);
  const [draft, setDraft] = useState(EMPTY_DRAFT);

  const visible = useMemo(
    () =>
      locales.filter((locale) => {
        const state = localeLifecycleState(locale);
        if (state === "deleted") return showRetired;
        if (state === "retired") return showRetired;
        return true;
      }),
    [locales, showRetired],
  );

  function toastResult(
    result: { success?: string; error?: string; requiresWriteLocales?: boolean },
    fallback: string,
  ) {
    const parts = [result.error, result.success].filter(Boolean);
    if (result.requiresWriteLocales && !hasWriteLocales) {
      parts.push("Shopify write_locales scope is missing — language Shopify writes stay read-only.");
    }
    pushToast({
      message: parts.join(" ") || fallback,
      tone: result.error ? "error" : "success",
    });
  }

  function run(
    label: string,
    action: () => Promise<{ success?: string; error?: string; requiresWriteLocales?: boolean }>,
  ) {
    startTransition(async () => {
      try {
        const result = await action();
        toastResult(result, `${label} done.`);
      } catch (error) {
        pushToast({
          message: error instanceof Error ? error.message : String(error),
          tone: "error",
        });
      }
    });
  }

  function closeImportPreview() {
    if (pending) return;
    setImportPreview(null);
    setPendingBundle(null);
    setConfirmImport(false);
  }

  function confirmImportApply() {
    if (!pendingBundle || !importPreview || !confirmImport) return;
    const bundle = pendingBundle;
    startTransition(async () => {
      try {
        const result = await importLanguageAction(bundle);
        toastResult(result, "Import finished.");
      } catch (error) {
        pushToast({
          message: error instanceof Error ? error.message : String(error),
          tone: "error",
        });
      }
      setImportPreview(null);
      setPendingBundle(null);
      setConfirmImport(false);
    });
  }

  function confirmPublish() {
    if (!publishCode) return;
    const code = publishCode;
    setPublishCode(null);
    run("Publish", () => publishLanguageAction(code));
  }

  return (
    <section className="adm-glass adm-glass__panel grid gap-5 p-5 md:p-6" data-component="LanguagesPanel">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="adm-glass__title">Languages</h2>
          <p className="adm-glass__caption mt-1">
            Add, publish, hide, restore, export, or import a language. Adding a language adds its tab
            everywhere in admin. Import always shows a preview before anything is written.
          </p>
        </div>
        <AdminCheckboxControl
          checked={showRetired}
          onChange={(event) => setShowRetired(event.target.checked)}
          label="Show retired"
        />
      </div>

      {!hasWriteLocales ? (
        <p role="status" className="adm-glass__note adm-glass__note--warn">
          <span className="adm-glass__warn-mark" aria-hidden="true">!</span>
          <span>
            Read-only for Shopify locale writes until the Synarava Sync app has the
            {" "}
            <code>write_locales</code>
            {" "}
            scope. Local Draft/Retired state still works.
          </span>
        </p>
      ) : null}

      {sourceViolation ? (
        <p role="alert" className="adm-glass__note adm-glass__note--warn">
          <span className="adm-glass__warn-mark" aria-hidden="true">!</span>
          <span>{sourceViolation}</span>
        </p>
      ) : null}
      {duplicateSegments.length > 0 ? (
        <p role="alert" className="adm-glass__note adm-glass__note--warn">
          <span className="adm-glass__warn-mark" aria-hidden="true">!</span>
          <span>Route segment conflict: {duplicateSegments.join(", ")}</span>
        </p>
      ) : null}

      <div className="adm-glass__table-wrap">
        <table className="adm-glass__table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Route</th>
              <th>State</th>
              <th>Shopify</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 ? (
              <tr>
                <td colSpan={5} className="adm-glass__caption py-8 text-center">
                  No languages to show. Add one below, or turn on “Show retired”.
                </td>
              </tr>
            ) : null}
            {visible.map((locale) => {
              const state = localeLifecycleState(locale);
              const canDelete =
                state === "retired"
                && retentionDaysElapsed(locale.retiredAt)
                && Boolean(exportChecksums[locale.code]);
              return (
                <tr key={locale.id}>
                  <td>
                    {locale.code}
                    {locale.isDefault ? " (source)" : ""}
                  </td>
                  <td>/{locale.routeSegment}</td>
                  <td>
                    <AdminStatusBadge tone={statusTone(state)}>{state}</AdminStatusBadge>
                  </td>
                  <td>{locale.shopifyLocale}</td>
                  <td>
                    <div className="flex flex-wrap gap-2">
                      {!locale.isDefault && state === "draft" ? (
                        <AdminButton
                          variant="primary"
                          disabled={pending}
                          onClick={() => setPublishCode(locale.code)}
                        >
                          Publish
                        </AdminButton>
                      ) : null}
                      {!locale.isDefault && state === "published" ? (
                        <AdminButton variant="ghost" disabled={pending} onClick={() => run("Hide", () => hideLanguageAction(locale.code))}>
                          Hide
                        </AdminButton>
                      ) : null}
                      {!locale.isDefault && state === "retired" ? (
                        <AdminButton variant="ghost" disabled={pending} onClick={() => run("Restore", () => restoreLanguageAction(locale.code))}>
                          Restore
                        </AdminButton>
                      ) : null}
                      {!locale.isDefault && state !== "deleted" ? (
                        <AdminButton
                          variant="ghost"
                          disabled={pending}
                          onClick={() =>
                            run("Export", async () => {
                              const result = await exportLanguageAction(locale.code);
                              downloadBundle(result.bundle);
                              setExportChecksums((current) => ({
                                ...current,
                                [locale.code]: result.bundle.checksum,
                              }));
                              return { success: `Exported ${locale.code}.` };
                            })
                          }
                        >
                          <Download size={14} aria-hidden="true" />
                          Export
                        </AdminButton>
                      ) : null}
                      {!locale.isDefault && state === "retired" ? (
                        <div className="grid min-w-[12rem] gap-1">
                          <AdminTextField
                            label={`Type ${locale.code} to delete`}
                            value={typedCodes[locale.code] ?? ""}
                            onChange={(event) =>
                              setTypedCodes((current) => ({
                                ...current,
                                [locale.code]: event.target.value,
                              }))
                            }
                          />
                          <AdminButton
                            variant="ghost"
                            disabled={pending || !canDelete}
                            title={
                              canDelete
                                ? "Delete translation data"
                                : `Export first; retention ${LOCALE_DELETE_RETENTION_DAYS} days`
                            }
                            onClick={() =>
                              run("Delete", () =>
                                deleteLanguageDataAction({
                                  code: locale.code,
                                  typedCode: typedCodes[locale.code] ?? "",
                                  exportChecksum: exportChecksums[locale.code] ?? "",
                                }),
                              )
                            }
                          >
                            Delete data
                          </AdminButton>
                        </div>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="grid gap-3 border-t pt-4" style={{ borderColor: "var(--glass-divider)" }}>
        <h3 className="adm-glass__section-title">Add language</h3>
        <p className="adm-glass__caption">
          After you add a language, its locale tab appears on products, collections, pages, and settings.
        </p>
        <div className="grid gap-3 md:grid-cols-3">
          <AdminTextField
            label="Code"
            value={draft.code}
            onChange={(event) => {
              const value = event.target.value;
              setDraft((current) => ({
                ...current,
                code: value,
                routeSegment: current.routeSegment || value,
                shopifyLocale: current.shopifyLocale || value,
                intlLocale: current.intlLocale || value,
              }));
            }}
          />
          <AdminTextField
            label="Route segment"
            value={draft.routeSegment}
            onChange={(event) => setDraft((current) => ({ ...current, routeSegment: event.target.value }))}
          />
          <AdminTextField
            label="Shopify locale"
            value={draft.shopifyLocale}
            onChange={(event) => setDraft((current) => ({ ...current, shopifyLocale: event.target.value }))}
          />
          <AdminTextField
            label="Intl locale"
            value={draft.intlLocale}
            onChange={(event) => setDraft((current) => ({ ...current, intlLocale: event.target.value }))}
          />
          <AdminTextField
            label="Name"
            value={draft.name}
            onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))}
          />
          <AdminTextField
            label="Native name"
            value={draft.nativeName}
            onChange={(event) => setDraft((current) => ({ ...current, nativeName: event.target.value }))}
          />
        </div>
        <AdminButton
          variant="primary"
          className="w-fit"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              try {
                const result = await addLanguageAction(draft);
                toastResult(result, "Add done.");
                if (result.success && !result.error) setDraft(EMPTY_DRAFT);
              } catch (error) {
                pushToast({
                  message: error instanceof Error ? error.message : String(error),
                  tone: "error",
                });
              }
            })
          }
        >
          Add
        </AdminButton>
      </div>

      <div className="grid gap-2 border-t pt-4" style={{ borderColor: "var(--glass-divider)" }}>
        <h3 className="adm-glass__section-title">Import language bundle</h3>
        <p className="adm-glass__caption">
          Choose a JSON export. You will see what differs and must confirm before Synarava is updated.
        </p>
        <AdminImmediateFileButton
          accept="application/json,.json"
          disabled={pending}
          label="Choose JSON file"
          onFile={(file) => {
            setConfirmImport(false);
            startTransition(async () => {
              try {
                const text = await file.text();
                const bundle = JSON.parse(text) as LanguageBundle;
                const result = await previewImportLanguageAction(bundle);
                if (result.error || !result.preview) {
                  pushToast({
                    message: result.error ?? "Could not build import preview.",
                    tone: "error",
                  });
                  return;
                }
                setPendingBundle(bundle);
                setImportPreview(result.preview);
              } catch (error) {
                pushToast({
                  message: error instanceof Error ? error.message : String(error),
                  tone: "error",
                });
              }
            });
          }}
        />
        <p className="adm-glass__caption inline-flex items-center gap-2">
          <Upload size={14} aria-hidden="true" />
          JSON export from Languages.
        </p>
      </div>

      <AdminConfirmModal
        open={Boolean(publishCode)}
        title="Publish language"
        description={PUBLISH_CONFIRM}
        confirmLabel="Publish"
        pending={pending}
        onCancel={() => setPublishCode(null)}
        onConfirm={confirmPublish}
      />

      {importPreview ? (
        <AdminModal
          open
          onClose={closeImportPreview}
          ariaLabel="Import preview — confirm before writing"
          portalClassName="adm-glass-root"
          className="adm-glass adm-glass__panel pointer-events-[initial] grid max-h-[min(88vh,40rem)] w-full max-w-3xl grid-rows-[min-content_minmax(0,1fr)_min-content] overflow-hidden p-0"
        >
          <header className="adm-glass__header">
            <div>
              <h2 className="adm-glass__title">
                Import
                {" "}
                {importPreview.locale.toUpperCase()}
              </h2>
              <p className="adm-glass__caption mt-1">
                Nothing is written until you confirm. Review the counts and sample changes below.
              </p>
            </div>
            <AdminButton
              variant="ghost"
              className="adm-glass__close !h-[30px] !w-[30px] !p-0"
              onClick={closeImportPreview}
              disabled={pending}
              aria-label="Close import preview"
            >
              <X className="size-4" aria-hidden="true" />
            </AdminButton>
          </header>
          <div className="adm-glass__scroll">
            <ul className="grid gap-2 sm:grid-cols-2">
              <li className="adm-glass__card">Products: {importPreview.counts.products}</li>
              <li className="adm-glass__card">Collections: {importPreview.counts.collections}</li>
              <li className="adm-glass__card">Pages: {importPreview.counts.pages}</li>
              <li className="adm-glass__card">Redirects: {importPreview.counts.redirects}</li>
              <li className="adm-glass__card sm:col-span-2">
                Fields that differ: {importPreview.counts.fieldsChanged}
                {" · "}
                New rows: {importPreview.counts.fieldsCreated}
              </li>
            </ul>
            {importPreview.samples.length === 0 ? (
              <p className="adm-glass__caption" role="status">
                No field values differ from what is stored today. You can still confirm to re-apply the bundle.
              </p>
            ) : (
              <div className="grid gap-3">
                <h3 className="adm-glass__section-title">Sample changes</h3>
                {importPreview.samples.map((sample) => (
                  <article
                    key={`${sample.entityType}:${sample.entityId}:${sample.fieldKey}:${sample.label}`}
                    className="adm-glass__card"
                  >
                    <p className="adm-glass__section-title">
                      {sample.entityType}
                      {" · "}
                      {sample.label}
                    </p>
                    <p className="adm-glass__caption mt-2">
                      Now:
                      {" "}
                      {sample.before || "— empty —"}
                    </p>
                    <p className="adm-glass__body mt-1">
                      After import:
                      {" "}
                      {sample.after || "— empty —"}
                    </p>
                  </article>
                ))}
                {importPreview.counts.fieldsChanged > importPreview.samples.length ? (
                  <p className="adm-glass__caption">
                    Showing {importPreview.samples.length} of {importPreview.counts.fieldsChanged} field changes.
                  </p>
                ) : null}
              </div>
            )}
            <AdminCheckboxControl
              className="max-w-xl"
              checked={confirmImport}
              onChange={(event) => setConfirmImport(event.target.checked)}
              label="I reviewed this preview and want to update Synarava with this import."
              labelClassName="text-xs leading-5"
            />
          </div>
          <footer className="adm-glass__footer">
            <AdminButton variant="secondary" onClick={closeImportPreview} disabled={pending}>
              Cancel
            </AdminButton>
            <AdminButton
              variant="primary"
              onClick={confirmImportApply}
              disabled={pending || !confirmImport}
            >
              {pending ? "Importing…" : "Confirm import"}
            </AdminButton>
          </footer>
        </AdminModal>
      ) : null}
    </section>
  );
}
