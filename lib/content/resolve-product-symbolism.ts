/**
 * Product page symbolism: all-or-nothing product copy, else complete main
 * collection copy, else hidden. Never mix fields across sources.
 */

export type SymbolismCopy = {
  symbolismLabel: string;
  symbolismTitle: string;
  symbolismBody: string;
  symbolismBody2: string;
};

export type ResolveProductSymbolismInput = {
  hideSymbolism: boolean;
  product: SymbolismCopy;
  collection: SymbolismCopy | null;
};

const EMPTY_SYMBOLISM: SymbolismCopy = {
  symbolismLabel: "",
  symbolismTitle: "",
  symbolismBody: "",
  symbolismBody2: "",
};

function text(value: string | null | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

function asCopy(source: SymbolismCopy | null | undefined): SymbolismCopy {
  if (!source) return EMPTY_SYMBOLISM;
  return {
    symbolismLabel: text(source.symbolismLabel),
    symbolismTitle: text(source.symbolismTitle),
    symbolismBody: text(source.symbolismBody),
    symbolismBody2: text(source.symbolismBody2),
  };
}

function isComplete(copy: SymbolismCopy): boolean {
  return Boolean(
    copy.symbolismLabel
    && copy.symbolismTitle
    && copy.symbolismBody
    && copy.symbolismBody2,
  );
}

/**
 * Resolve storefront symbolism for one product.
 * - hideSymbolism → empty (section never shown)
 * - all 4 product fields filled → product copy
 * - else all 4 main-collection fields filled → collection copy
 * - else empty
 */
export function resolveProductSymbolism(input: ResolveProductSymbolismInput): SymbolismCopy {
  if (input.hideSymbolism) return EMPTY_SYMBOLISM;

  const product = asCopy(input.product);
  if (isComplete(product)) return product;

  const collection = asCopy(input.collection);
  if (isComplete(collection)) return collection;

  return EMPTY_SYMBOLISM;
}
