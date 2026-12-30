import { ArrowDownToLine } from "lucide-react";

import { AdminSectionCard } from "@/components/synarava-cms";
import type { ShopifyProductFact } from "@/lib/shopify/product-facts";
import { isSynaravaLocalCharacteristicKey } from "@/lib/products/characteristics";
import {
  isShopifyOwnedCharacteristicKey,
  isShopifyProductSpecCustomKey,
} from "@/lib/products/shopify-product-specs";

/** Pull projections that are not edited in Shopify product specs above. */
function isVerificationFact(fact: ShopifyProductFact): boolean {
  if (fact.key === "category" || fact.key === "vendor" || fact.key === "productType") return false;
  if (fact.key.startsWith("custom.") && isShopifyProductSpecCustomKey(fact.key.slice("custom.".length))) {
    return false;
  }
  if (fact.key.startsWith("characteristic:")) {
    const key = fact.key.slice("characteristic:".length);
    return !isShopifyOwnedCharacteristicKey(key) && !isSynaravaLocalCharacteristicKey(key);
  }
  return true;
}

/** Read-only Pull verification — editable Shopify specs live in ShopifyProductSpecsFields. */
export function ShopifyProductFactsPanel({
  facts,
  linked,
}: {
  facts: ShopifyProductFact[];
  linked: boolean;
}) {
  const verificationFacts = facts.filter(isVerificationFact);

  return (
    <AdminSectionCard
      data-component="ShopifyProductFactsPanel"
      icon={ArrowDownToLine}
      title="Last pull from Shopify"
      help="Facts read from Shopify that are not edited here: category attributes, product weight, country of origin. Material, care, finish and fit are edited in Product specs. Refresh with Pull."
    >
      {!linked ? (
        <p className="text-sm text-[var(--adm-muted)]">
          Link this product to Shopify and Pull to see remote facts here.
        </p>
      ) : verificationFacts.length === 0 ? (
        <p className="text-sm text-[var(--adm-muted)]">
          No extra Pull projections beyond the editable product specs.
        </p>
      ) : (
        <dl className="grid gap-3 text-sm grid-cols-2">
          {verificationFacts.map((fact) => (
            <div key={fact.key} className="grid gap-0.5">
              <dt className="adm-label">{fact.label}</dt>
              <dd className="text-[var(--adm-ink)]">{fact.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </AdminSectionCard>
  );
}
