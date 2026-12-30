"use client";

import { useEffect, useId, useState, useTransition, type ReactNode } from "react";
import { Sparkles } from "lucide-react";

import { generateProductContentAction } from "@/app/admin/actions/ai-content";
import {
  fingerprintAiSourceFields,
  formatFailedApplyMessage,
  type AiFieldSelectionKey,
} from "@/components/admin/products/ai-content-apply";
import { toastMessageForGenerateError } from "@/components/admin/products/ai-content-errors";
import { AiContentPreviewModal } from "@/components/admin/products/ai-content-preview-modal";
import { useAdminToast } from "@/components/admin/shared/admin-toast";
import {
  AdminButton,
  AdminCheckboxControl,
  AdminModal,
} from "@/components/synarava-cms";
import type {
  AiField,
  AiLocale,
  ProductContentDraft,
} from "@/lib/ai/product-content/contract";

function localeLabel(code: AiLocale): string {
  try {
    const name = new Intl.DisplayNames(["en"], { type: "language" }).of(code);
    return name ? `${name} (${code.toUpperCase()})` : code.toUpperCase();
  } catch {
    return code.toUpperCase();
  }
}

export type AiApplySelectionsReport = {
  applied: readonly AiFieldSelectionKey[];
  failed: readonly AiFieldSelectionKey[];
};

export type AiContentGenerateControlProps = {
  productId: string;
  /** ISO string of product.updatedAt — stale-guard baseline. */
  productUpdatedAt: string;
  /** Locales available in the editor tabs (always includes en via UI). */
  availableLocales: readonly AiLocale[];
  formRef: React.RefObject<HTMLFormElement | null>;
  getCurrent: (locale: AiLocale, field: AiField) => string;
  onApplySelections: (
    draft: ProductContentDraft,
    selected: ReadonlySet<AiFieldSelectionKey>,
  ) => AiApplySelectionsReport | void;
  /** Places the button. State stays here, so a field remount on Save cannot drop a running generation. */
  children?: (trigger: ReactNode) => ReactNode;
};

export function formatGeneratingStatus(locales: readonly AiLocale[]): string {
  return `Generating ${locales.map((locale) => locale.toUpperCase()).join(" · ")}…`;
}

/**
 * Product-tab header control: pick locales → generate → preview → apply to form.
 */
export function AiContentGenerateControl({
  productId,
  productUpdatedAt,
  availableLocales,
  formRef,
  getCurrent,
  onApplySelections,
  children = (trigger) => trigger,
}: AiContentGenerateControlProps) {
  const { pushToast } = useAdminToast();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [draft, setDraft] = useState<ProductContentDraft | null>(null);
  const [fingerprintAtGenerate, setFingerprintAtGenerate] = useState("");
  const [fingerprintNow, setFingerprintNow] = useState("");
  const [localesAtGenerate, setLocalesAtGenerate] = useState<AiLocale[]>([]);
  const [generatingLocales, setGeneratingLocales] = useState<AiLocale[]>([]);
  const [generating, setGenerating] = useState(false);
  const [, startTransition] = useTransition();
  const pickerTitleId = useId();

  const localesForPicker = availableLocales.filter((locale, index, all) => all.indexOf(locale) === index);
  const [picked, setPicked] = useState<Set<AiLocale>>(
    () => new Set(localesForPicker),
  );

  function openPicker() {
    setPicked(new Set(localesForPicker));
    setPickerOpen(true);
  }

  function toggleLocale(locale: AiLocale, checked: boolean) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (checked) next.add(locale);
      else next.delete(locale);
      return next;
    });
  }

  function runGenerate() {
    const locales = localesForPicker.filter((locale) => picked.has(locale));
    if (locales.length === 0) {
      pushToast({ message: "Pick at least one language.", tone: "info" });
      return;
    }
    const fingerprint = fingerprintAiSourceFields(formRef.current, locales);
    setPickerOpen(false);
    setGenerating(true);
    setGeneratingLocales(locales);
    startTransition(async () => {
      try {
        const result = await generateProductContentAction(productId, locales);
        if (!result.ok) {
          pushToast({ message: toastMessageForGenerateError(result), tone: "error" });
          return;
        }
        setLocalesAtGenerate(locales);
        setFingerprintAtGenerate(fingerprint);
        setFingerprintNow(fingerprint);
        setDraft(result.draft);
        setPreviewOpen(true);
      } finally {
        setGenerating(false);
        setGeneratingLocales([]);
      }
    });
  }

  function handleApply(selected: ReadonlySet<AiFieldSelectionKey>) {
    if (!draft) return;
    const report = onApplySelections(draft, selected);
    const failed = report?.failed ?? [];
    if (failed.length > 0) {
      pushToast({ message: formatFailedApplyMessage(failed), tone: "error" });
    } else {
      pushToast({
        message: "AI fields applied to the form. Review and Save when ready.",
        tone: "success",
      });
    }
    setPreviewOpen(false);
    setDraft(null);
  }

  // Refresh fingerprint from the live form while preview is open (no ref reads during render).
  useEffect(() => {
    if (!previewOpen) return;
    const form = formRef.current;
    if (!form) return;
    const locales = localesAtGenerate;
    function refresh() {
      setFingerprintNow(fingerprintAiSourceFields(form, locales));
    }
    refresh();
    form.addEventListener("input", refresh);
    form.addEventListener("change", refresh);
    return () => {
      form.removeEventListener("input", refresh);
      form.removeEventListener("change", refresh);
    };
  }, [previewOpen, localesAtGenerate, formRef]);

  const trigger = (
      <div
        className="flex flex-col items-end gap-1"
        data-testid="ai-content-generate"
      >
        <AdminButton
          type="button"
          variant="secondary"
          busy={generating}
          onClick={openPicker}
          leadingIcon={<Sparkles className="size-3.5" aria-hidden="true" />}
          data-testid="ai-content-generate-button"
        >
          {generating ? "Generating…" : "Generate with AI"}
        </AdminButton>
        {generating && generatingLocales.length > 0 ? (
          <p
            className="text-xs text-[var(--adm-muted)]"
            aria-live="polite"
            data-testid="ai-content-generating-status"
          >
            {formatGeneratingStatus(generatingLocales)}
          </p>
        ) : null}
      </div>
  );

  return (
    <>
      {children(trigger)}

      <AdminModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        ariaLabelledBy={pickerTitleId}
        className="grid w-full max-w-md gap-3 p-6"
      >
        <h2 id={pickerTitleId} className="adm-title-sm">
          Languages to generate
        </h2>
        <p className="text-xs text-[var(--adm-muted)]">
          Same languages as the product editor tabs. English title is never overwritten.
        </p>
        <div className="grid gap-2">
          {localesForPicker.map((locale) => (
            <AdminCheckboxControl
              key={locale}
              id={`ai-locale-${locale}`}
              label={localeLabel(locale)}
              checked={picked.has(locale)}
              onChange={(event) => toggleLocale(locale, event.target.checked)}
            />
          ))}
        </div>
        <div className="mt-2 flex flex-wrap justify-end gap-2">
          <AdminButton variant="ghost" onClick={() => setPickerOpen(false)}>
            Cancel
          </AdminButton>
          <AdminButton
            variant="primary"
            busy={generating}
            disabled={picked.size === 0}
            onClick={runGenerate}
            data-testid="ai-content-confirm-generate"
          >
            Generate
          </AdminButton>
        </div>
      </AdminModal>

      <AiContentPreviewModal
        open={previewOpen && Boolean(draft)}
        draft={draft}
        productUpdatedAt={productUpdatedAt}
        fingerprintAtGenerate={fingerprintAtGenerate}
        fingerprintNow={fingerprintNow}
        getCurrent={getCurrent}
        onClose={() => {
          setPreviewOpen(false);
          setDraft(null);
        }}
        onApply={handleApply}
      />
    </>
  );
}
