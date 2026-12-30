"use client";

import { useState } from "react";

import {
  AdminCheckboxControl,
  AdminCollapsiblePanel,
  AdminHelp,
  AdminReadonlyField,
  AdminTextField,
  type AdminFormValidation,
} from "@/components/synarava-cms";
import {
  PRODUCT_FIELD_MESSAGES,
  type ProductFieldName,
} from "@/lib/products/product-form-validation";

function parseMoneyInput(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const amount = Number(trimmed);
  if (!Number.isFinite(amount)) return null;
  return amount;
}

function formatMoney(amount: number | null): string {
  if (amount == null) return "—";
  return amount.toLocaleString("en-IE", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatMargin(price: number | null, cost: number | null): string {
  if (price == null || cost == null || price <= 0) return "—";
  const margin = ((price - cost) / price) * 100;
  if (!Number.isFinite(margin)) return "—";
  return `${margin.toFixed(1)}%`;
}

function formatCompareAtDisplay(raw: string): string | null {
  const amount = parseMoneyInput(raw);
  if (amount == null || amount <= 0) return null;
  return formatMoney(amount);
}

function formatCostDisplay(raw: string): string | null {
  const amount = parseMoneyInput(raw);
  if (amount == null || amount < 0) return null;
  return formatMoney(amount);
}

/**
 * Shopify Price card projection: editable price + taxable; compare-at and cost
 * are pull projections (edit in Shopify Admin). Profit / margin are local UI math.
 */
export function ProductPriceFields({
  draft,
  fieldErrors,
  validation,
}: {
  draft: {
    price: string;
    compareAt: string;
    taxable: boolean;
    cost: string;
    /** Set when Shopify unit cost differs from OUR displayed cost. */
    shopifyCost?: string;
  };
  fieldErrors: Partial<Record<ProductFieldName, string>>;
  validation: AdminFormValidation<ProductFieldName>;
}) {
  const [price, setPrice] = useState(draft.price);

  const priceAmount = parseMoneyInput(price);
  const costAmount = parseMoneyInput(draft.cost);
  const profit = priceAmount != null && costAmount != null ? priceAmount - costAmount : null;
  const marginLabel = formatMargin(priceAmount, costAmount);
  const marginDisplay = marginLabel === "—" ? null : marginLabel;

  return (
    <div className="adm-section-card" data-component="ProductPriceFields">
      <AdminTextField
        label="Price"
        owner="Shopify"
        required
        name="price"
        type="number"
        min="0.01"
        step="0.01"
        inputMode="decimal"
        startAdornment="€"
        data-validation-message={PRODUCT_FIELD_MESSAGES.price}
        value={price}
        onChange={(event) => {
          setPrice(event.target.value);
          validation.clearFieldError("price");
        }}
        error={fieldErrors.price}
        errorId={validation.fieldErrorId("price")}
        {...validation.fieldProps("price")}
      />

      <AdminCollapsiblePanel title="Additional display prices" defaultOpen>
        <div className="grid gap-4">
          <AdminReadonlyField
            label="Compare-at price"
            owner="Shopify"
            value={formatCompareAtDisplay(draft.compareAt)}
            emptyLabel="Not set"
            help={(
              <AdminHelp label="Compare-at guidance">
                Struck-through original price when higher than Price. Synarava shows
                the Shopify value only — edit compare-at in Shopify Admin. Rules for
                lawful discount/reference pricing are still being confirmed.
              </AdminHelp>
            )}
          />
        </div>
      </AdminCollapsiblePanel>

      <AdminCheckboxControl
        name="taxable"
        value="1"
        label="Charge tax on this product"
        defaultChecked={draft.taxable}
      />

      <div
        className="grid gap-3 pt-4 sm:grid-cols-3"
        style={{ borderTop: "1px solid color-mix(in srgb, var(--adm-cool) 16%, var(--adm-border))" }}
      >
        <AdminReadonlyField
          label="Cost"
          owner="Shopify"
          value={(() => {
            const ours = formatCostDisplay(draft.cost);
            const shopify = draft.shopifyCost ? formatCostDisplay(draft.shopifyCost) : null;
            if (ours == null && !shopify) return null;
            return (
              <>
                {ours}
                {shopify ? (
                  <span
                    className={ours ? "ml-2 text-xs font-normal" : "text-xs font-normal"}
                    style={{ color: "var(--adm-muted)" }}
                    title={`Shopify: ${shopify}`}
                    data-cost-shopify-marker="true"
                  >
                    Shopify: {shopify}
                  </span>
                ) : null}
              </>
            );
          })()}
          emptyLabel="Not set"
          help={(
            <AdminHelp label="Cost guidance">
              Synarava shows OUR stored unit cost so conflicts stay visible. Edit the
              live InventoryItem cost in Shopify Admin; Synarava does not push cost
              from this field.
            </AdminHelp>
          )}
        />
        <AdminReadonlyField
          label="Profit"
          value={profit == null ? null : formatMoney(profit)}
          help={(
            <AdminHelp label="Profit guidance">
              Price minus Cost. Local calculation only — not stored in Shopify or Synarava.
            </AdminHelp>
          )}
        />
        <AdminReadonlyField
          label="Margin"
          value={marginDisplay}
          help={(
            <AdminHelp label="Margin guidance">
              Profit as a percent of Price. Local calculation only — not stored.
            </AdminHelp>
          )}
        />
      </div>
    </div>
  );
}
