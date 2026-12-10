import { checkRateLimit } from "@/lib/auth/rate-limit";
import {
  estimateCostUsd,
  estimateGenerationCeilingCostUsd,
  getAiContentModel,
  getRateLimitOpts,
  GEMINI_TIMEOUT_MS,
  isAiContentEnabled,
  isAiEditorPassEnabled,
} from "@/lib/ai/config";
import {
  assertMonthlyBudgetAvailable,
  writeAiGenerationAudit,
} from "@/lib/ai/product-content/budget";
import type {
  AiLocale,
  GenerateResult,
  ProductContentDraft,
} from "@/lib/ai/product-content/contract";
import {
  buildProductContentFacts,
  scrubPromptInjectionFromFacts,
  truncateFactsForPrompt,
  type ProductForFacts,
} from "@/lib/ai/product-content/facts";
import {
  adminLocalesFromRegistry,
  normalizeRequestedAiLocales,
} from "@/lib/ai/product-content/locales";
import {
  ContentProviderNotConfiguredError,
  getContentProvider,
  type ContentProvider,
} from "@/lib/ai/product-content/provider";
import {
  buildEditorSystemInstruction,
  buildEditorUserPrompt,
  buildSystemInstruction,
  buildUserPrompt,
} from "@/lib/ai/product-content/prompt";
import { buildProductContentResponseSchema } from "@/lib/ai/product-content/schema";
import { validateAndNormalizeDraftLocales } from "@/lib/ai/product-content/validate";
import { db } from "@/lib/db";
import { getStorefrontLocales } from "@/lib/i18n/storefront-locale-cache";
import { shopifyProductSpecValuesFromWindows } from "@/lib/products/shopify-product-specs";

export type AdminActor = {
  username: string;
  sessionId: string;
};

async function resolveRegisteredLocaleCodes(): Promise<string[]> {
  return adminLocalesFromRegistry(await getStorefrontLocales());
}

type ProviderUsage = {
  model: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
};

function normalizeLocales(
  locales: readonly AiLocale[],
  registeredCodes: readonly string[],
): AiLocale[] {
  return normalizeRequestedAiLocales(locales, registeredCodes);
}

function sumUsage(a: ProviderUsage, b: ProviderUsage | null): ProviderUsage {
  if (!b) return a;
  return {
    model: a.model || b.model,
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    latencyMs: a.latencyMs + b.latencyMs,
  };
}

async function loadProductForFacts(productId: string): Promise<
  | (ProductForFacts & { updatedAt: Date })
  | null
> {
  const row = await db.product.findUnique({
    where: { id: productId },
    select: {
      id: true,
      name: true,
      productType: true,
      materialLine: true,
      shortDescription: true,
      description: true,
      seoTitle: true,
      seoDescription: true,
      details: true,
      extras: true,
      shopifySnapshot: true,
      updatedAt: true,
      characteristics: {
        select: {
          key: true,
          label: true,
          textValue: true,
          numberValue: true,
          booleanValue: true,
          unit: true,
        },
        orderBy: { sortOrder: "asc" },
      },
      collections: {
        select: {
          collection: { select: { name: true } },
        },
      },
      translations: {
        select: {
          locale: true,
          title: true,
          shortDescription: true,
          description: true,
          materialLine: true,
          seoTitle: true,
          seoDescription: true,
        },
      },
    },
  });
  if (!row) return null;
  const { extras, shopifySnapshot, ...rest } = row;
  return {
    ...rest,
    enSpecs: shopifyProductSpecValuesFromWindows(extras, shopifySnapshot),
  };
}

function isProviderRateLimited(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    /\b429\b/.test(lower) ||
    lower.includes("resource_exhausted") ||
    lower.includes("rate limit") ||
    lower.includes("rate-limit") ||
    lower.includes("too many requests") ||
    lower.includes("quota") ||
    lower.includes("exceeded your current quota")
  );
}

/** Strip API keys / bearer tokens from provider errors before they reach the client. */
export function redactProviderSecrets(message: string): string {
  const key = process.env.GEMINI_API_KEY?.trim();
  let next = message;
  if (key && key.length > 0) {
    next = next.split(key).join("[redacted]");
  }
  next = next.replace(/\bAIza[0-9A-Za-z_-]{20,}\b/g, "[redacted]");
  next = next.replace(/\bsk-[A-Za-z0-9_-]{10,}\b/g, "[redacted]");
  next = next.replace(/(api[_-]?key|token|bearer)\s*[:=]\s*["']?[^\s"'&,}]+/gi, "$1=[redacted]");
  return next;
}

function mapProviderError(error: unknown): GenerateResult {
  if (error instanceof ContentProviderNotConfiguredError) {
    return {
      ok: false,
      code: "disabled",
      message: "AI content provider is not configured",
    };
  }
  if (error instanceof Error && error.name === "AbortError") {
    return {
      ok: false,
      code: "timeout",
      message: "Provider request timed out",
    };
  }
  const raw = error instanceof Error ? error.message : "Provider request failed";
  const message = redactProviderSecrets(raw);
  const lower = message.toLowerCase();
  if (lower.includes("timeout") || lower.includes("aborted")) {
    return { ok: false, code: "timeout", message: "Provider request timed out" };
  }
  if (isProviderRateLimited(message)) {
    return {
      ok: false,
      code: "rate_limited",
      message: "Provider rate limited or quota exceeded",
    };
  }
  return { ok: false, code: "provider_error", message: "Provider request failed" };
}

/**
 * Core generate flow (read-only Product load; sole write = AuditLog).
 * Production ContentProvider = Gemini (AI_CONTENT_MODEL).
 * Optional second editor pass when AI_EDITOR_PASS is on.
 */
export async function generateProductContent(input: {
  productId: string;
  locales: AiLocale[];
  actor: AdminActor;
  /** Optional override (tests). Defaults to getContentProvider(). */
  provider?: ContentProvider;
  /** Test override for editor pass (defaults to isAiEditorPassEnabled()). */
  editorPass?: boolean;
  /**
   * Script-only: skip AuditLog write (M4 evaluate). Default false.
   * Admin UI / server actions must never pass true.
   */
  dryRun?: boolean;
}): Promise<GenerateResult> {
  if (!isAiContentEnabled()) {
    return {
      ok: false,
      code: "disabled",
      message: "AI content generation is disabled (AI_CONTENT_ENABLED)",
    };
  }

  const registeredCodes = await resolveRegisteredLocaleCodes();
  const locales = normalizeLocales(input.locales, registeredCodes);
  if (locales.length === 0) {
    return {
      ok: false,
      code: "invalid_output",
      message: "At least one registered locale is required (unknown locales are rejected)",
    };
  }

  const rate = await checkRateLimit(
    "ai.product_content.generate",
    input.actor.username,
    getRateLimitOpts(),
  );
  if (!rate.ok) {
    return {
      ok: false,
      code: "rate_limited",
      message: rate.error,
    };
  }

  const product = await loadProductForFacts(input.productId);
  if (!product) {
    return {
      ok: false,
      code: "not_found",
      message: "Product not found",
    };
  }

  // Scrub instruction-smuggling before prompt + claim corpus (defense in depth).
  const scrubbed = scrubPromptInjectionFromFacts(buildProductContentFacts(product));
  const prepared = truncateFactsForPrompt(scrubbed.facts);
  if (!prepared.ok) {
    return {
      ok: false,
      code: "invalid_output",
      message: prepared.message,
    };
  }

  const facts = prepared.facts;
  const sourceWarnings: ProductContentDraft["warnings"] = [
    ...scrubbed.warnings,
    ...(prepared.truncated
      ? [{ locale: "en" as const, field: "description" as const, message: "source truncated" }]
      : []),
  ];

  const editorPass = input.editorPass ?? isAiEditorPassEnabled();
  const estimatedAdditionalUsd = estimateGenerationCeilingCostUsd(prepared.inputChars, {
    editorPass,
    model: getAiContentModel(),
  });
  const budget = await assertMonthlyBudgetAvailable(estimatedAdditionalUsd);
  if (!budget.ok) {
    return {
      ok: false,
      code: "budget_exhausted",
      message: `Monthly AI budget exhausted (spent $${budget.spent.toFixed(4)} / $${budget.budget})`,
    };
  }

  const provider = input.provider ?? getContentProvider();
  const system = buildSystemInstruction(locales);
  const user = buildUserPrompt(facts, locales);
  const responseSchema = buildProductContentResponseSchema(locales);

  let firstResult: Awaited<ReturnType<ContentProvider>>;
  try {
    firstResult = await provider({
      system,
      user,
      jsonSchema: responseSchema as unknown as object,
      timeoutMs: GEMINI_TIMEOUT_MS,
    });
  } catch (error) {
    return mapProviderError(error);
  }

  const firstValidated = validateAndNormalizeDraftLocales(
    firstResult.json,
    facts,
    locales,
  );

  if (!firstValidated) {
    const costUsd = estimateCostUsd(
      firstResult.usage.model,
      firstResult.usage.inputTokens,
      firstResult.usage.outputTokens,
    );
    if (!input.dryRun) {
      await writeAiGenerationAudit({
        productId: product.id,
        adminUsername: input.actor.username,
        adminSessionId: input.actor.sessionId,
        usage: {
          model: firstResult.usage.model,
          inputTokens: firstResult.usage.inputTokens,
          outputTokens: firstResult.usage.outputTokens,
          costUsd,
          latencyMs: firstResult.usage.latencyMs,
          productId: product.id,
          locales,
          outcome: "invalid_output",
        },
      });
    }
    return {
      ok: false,
      code: "invalid_output",
      message: "Model returned invalid JSON for product content schema",
    };
  }

  let finalLocales = firstValidated.locales;
  let finalWarnings = [...sourceWarnings, ...firstValidated.warnings];
  let secondUsage: ProviderUsage | null = null;

  if (editorPass) {
    try {
      const editorResult = await provider({
        system: buildEditorSystemInstruction(locales),
        user: buildEditorUserPrompt(facts, firstValidated.locales, locales),
        jsonSchema: responseSchema as unknown as object,
        timeoutMs: GEMINI_TIMEOUT_MS,
      });
      secondUsage = editorResult.usage;

      const editorValidated = validateAndNormalizeDraftLocales(
        editorResult.json,
        facts,
        locales,
      );
      if (!editorValidated) {
        finalWarnings = [
          ...finalWarnings,
          { locale: "en", field: "description", message: "editor skipped" },
        ];
      } else {
        finalLocales = editorValidated.locales;
        finalWarnings = [...sourceWarnings, ...editorValidated.warnings];
      }
    } catch {
      finalWarnings = [
        ...finalWarnings,
        { locale: "en", field: "description", message: "editor skipped" },
      ];
    }
  }

  const combinedUsage = sumUsage(firstResult.usage, secondUsage);
  const costUsd = estimateCostUsd(
    combinedUsage.model,
    combinedUsage.inputTokens,
    combinedUsage.outputTokens,
  );

  if (!input.dryRun) {
    await writeAiGenerationAudit({
      productId: product.id,
      adminUsername: input.actor.username,
      adminSessionId: input.actor.sessionId,
      usage: {
        model: combinedUsage.model,
        inputTokens: combinedUsage.inputTokens,
        outputTokens: combinedUsage.outputTokens,
        costUsd,
        latencyMs: combinedUsage.latencyMs,
        productId: product.id,
        locales,
        outcome: "ok",
      },
    });
  }

  return {
    ok: true,
    draft: {
      productId: product.id,
      sourceUpdatedAt: product.updatedAt.toISOString(),
      locales: finalLocales,
      warnings: finalWarnings,
      usage: {
        model: combinedUsage.model,
        inputTokens: combinedUsage.inputTokens,
        outputTokens: combinedUsage.outputTokens,
        costUsd,
        latencyMs: combinedUsage.latencyMs,
      },
    },
  };
}
