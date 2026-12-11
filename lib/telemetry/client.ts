import {
  COMMERCE_EVENT_NAME,
  type CommerceEventDetail,
  type CommerceEcommerce,
  type CommerceItem,
} from "@/lib/analytics/commerce";
import { metaContentId } from "@/lib/analytics/meta-content-id";
import { hasAnalyticsConsent, hasMarketingConsent } from "@/lib/privacy/consent";
import { clarityEvent, clarityUpgrade } from "@/lib/telemetry/clarity";

type DataLayerEntry = Record<string, unknown>;

type TelemetryWindow = Window & {
  dataLayer?: DataLayerEntry[];
  __synaravaTelemetryInitialized?: boolean;
  fbq?: (...args: unknown[]) => void;
};

/** Max hold before Shopify checkout navigation so InitiateCheckout can flush. */
export const META_INITIATE_CHECKOUT_HOLD_MS = 300;

export type ClientTelemetryKind =
  | "client_error"
  | "unhandled_rejection"
  | "navigation_start"
  | "web_vital";

const BLOCKED_COMMERCE_KEYS = new Set([
  "address",
  "address1",
  "address2",
  "cartId",
  "checkoutUrl",
  "customerId",
  "email",
  "firstName",
  "fullName",
  "lastName",
  "notes",
  "phone",
]);

const GA4_ECOMMERCE_EVENTS = new Set(["view_item", "add_to_cart", "begin_checkout"]);
// Standard events: https://developers.facebook.com/docs/meta-pixel/reference
// Purchase comes from Shopify checkout, never from the storefront.
const META_EVENTS: Record<string, string> = {
  view_item: "ViewContent",
  add_to_cart: "AddToCart",
  begin_checkout: "InitiateCheckout",
};

const GA4_ITEM_KEYS = new Set<keyof CommerceItem>([
  "item_id",
  "item_name",
  "item_brand",
  "item_category",
  "item_category2",
  "item_list_name",
  "item_variant",
  "price",
  "quantity",
]);

function telemetryWindow(): TelemetryWindow | null {
  return typeof window === "undefined" ? null : window as TelemetryWindow;
}
function pushDataLayer(entry: DataLayerEntry) {
  const target = telemetryWindow();
  if (!target || !hasAnalyticsConsent()) return;

  target.dataLayer ??= [];
  target.dataLayer.push(entry);
}

function newMetaEventId(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
  } catch {
    // fall through
  }
  return `evt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

function metaContentIds(ecommerce: CommerceEcommerce): string[] {
  return ecommerce.items
    .map((item) => metaContentId(item))
    .filter((id): id is string => Boolean(id));
}

/**
 * Hold checkout navigation only when the Meta pixel can actually receive
 * InitiateCheckout (fbq present + marketing consent). Otherwise navigate immediately.
 */
export function metaInitiateCheckoutHoldMs(): number {
  if (typeof window === "undefined") return 0;
  if (!window.fbq || !hasMarketingConsent()) return 0;
  return META_INITIATE_CHECKOUT_HOLD_MS;
}

function trackMeta(name: string, ecommerce: CommerceEcommerce) {
  const send = () => {
    const fbq = window.fbq;
    if (!fbq || !hasMarketingConsent()) return false;
    const content_ids = metaContentIds(ecommerce);
    // Variant-level catalog IDs only — skip rather than send SKU/slug mismatches.
    if (content_ids.length === 0) return true;
    // eventID: https://developers.facebook.com/documentation/ads-commerce/conversions-api/deduplicate-pixel-and-server-events
    fbq("track", name, {
      content_type: "product",
      content_ids,
      currency: ecommerce.currency,
      value: ecommerce.value,
    }, { eventID: newMetaEventId() });
    return true;
  };
  // ponytail: one retry because view_item can fire before the pixel script runs;
  // queue events if slow networks ever show gaps.
  if (!send()) window.setTimeout(send, 2000);
}

function safePath(value: string | null | undefined) {
  if (!value) return null;

  try {
    return new URL(value, window.location.origin).pathname;
  } catch {
    return null;
  }
}

function sanitizeCommerceProperties(
  properties: CommerceEventDetail["properties"],
) {
  return Object.fromEntries(
    Object.entries(properties).filter(([key, value]) => (
      !BLOCKED_COMMERCE_KEYS.has(key)
      && (value === null
        || typeof value === "boolean"
        || typeof value === "number"
        || typeof value === "string")
    )),
  );
}

function finiteNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function shortString(value: unknown) {
  return typeof value === "string" && value.length <= 300 ? value : undefined;
}

function numericShopifyId(value: unknown): string | undefined {
  const raw = shortString(value);
  return raw && /^\d+$/.test(raw) ? raw : undefined;
}

function sanitizeCommerceItem(value: unknown): CommerceItem | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;

  const source = value as Record<string, unknown>;
  const itemId = shortString(source.item_id);
  if (!itemId) return null;

  const item: Record<string, string | number> = { item_id: itemId };
  for (const key of GA4_ITEM_KEYS) {
    if (key === "item_id") continue;
    const next = key === "price" || key === "quantity"
      ? finiteNumber(source[key])
      : shortString(source[key]);
    if (next !== undefined) item[key] = next;
  }
  const productId = numericShopifyId(source.shopify_product_id);
  const variantId = numericShopifyId(source.shopify_variant_id);
  if (productId) item.shopify_product_id = productId;
  if (variantId) item.shopify_variant_id = variantId;
  return item as CommerceItem;
}

function toGa4Ecommerce(ecommerce: CommerceEcommerce): CommerceEcommerce {
  return {
    ...ecommerce,
    items: ecommerce.items.map((item) => {
      const {
        shopify_product_id: _productId,
        shopify_variant_id: _variantId,
        ...ga4
      } = item;
      void _productId;
      void _variantId;
      return ga4;
    }),
  };
}

function sanitizeEcommerce(value: unknown): CommerceEcommerce | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const source = value as Record<string, unknown>;
  const items = Array.isArray(source.items)
    ? source.items.slice(0, 100).map(sanitizeCommerceItem).filter((item): item is CommerceItem => Boolean(item))
    : [];
  if (items.length === 0) return null;

  const ecommerce: CommerceEcommerce = { items };
  const currency = shortString(source.currency);
  const amount = finiteNumber(source.value);
  if (currency) ecommerce.currency = currency;
  if (amount !== undefined) ecommerce.value = amount;
  return ecommerce;
}

function isCommerceEventDetail(value: unknown): value is CommerceEventDetail {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<CommerceEventDetail>;
  return (
    typeof candidate.event === "string"
    && candidate.schemaVersion === 1
    && Boolean(candidate.properties)
    && typeof candidate.properties === "object"
  );
}

function forwardCommerceEvent(event: Event) {
  if (!(event instanceof CustomEvent) || !isCommerceEventDetail(event.detail)) return;

  // A completed purchase is intentionally never sourced from the storefront.
  // Shopify's consent-aware checkout_completed customer event is authoritative.
  if (event.detail.event === "checkout_completed") return;

  if (GA4_ECOMMERCE_EVENTS.has(event.detail.event)) {
    const ecommerce = sanitizeEcommerce(event.detail.properties.ecommerce);
    if (!ecommerce) return;
    trackMeta(META_EVENTS[event.detail.event], ecommerce);
    pushDataLayer({ ecommerce: null });
    pushDataLayer({
      event: event.detail.event,
      ecommerce: toGa4Ecommerce(ecommerce),
      synarava: {
        schemaVersion: event.detail.schemaVersion,
        ...sanitizeCommerceProperties(
          (event.detail.properties.metadata as Record<string, unknown> | undefined) ?? {},
        ),
      },
    });
    // Clarity funnel mirror: event name only (no ecommerce/PII payload).
    clarityEvent(event.detail.event);
    if (event.detail.event === "add_to_cart" || event.detail.event === "begin_checkout") {
      clarityUpgrade(event.detail.event);
    }
    return;
  }

  pushDataLayer({
    event: event.detail.event,
    synarava: {
      schemaVersion: event.detail.schemaVersion,
      ...sanitizeCommerceProperties(event.detail.properties),
    },
  });
}

export function publishClientTelemetry(
  kind: ClientTelemetryKind,
  properties: Record<string, boolean | number | string | null | undefined> = {},
) {
  pushDataLayer({
    event: "synarava_telemetry",
    telemetry: {
      kind,
      schemaVersion: 1,
      ...Object.fromEntries(
        Object.entries(properties).filter(([, value]) => value !== undefined),
      ),
    },
  });
}

function captureClientError(event: ErrorEvent) {
  publishClientTelemetry("client_error", {
    errorType: event.error instanceof Error ? event.error.name : "Error",
    sourcePath: safePath(event.filename),
    line: event.lineno || null,
    column: event.colno || null,
  });
}

function captureUnhandledRejection(event: PromiseRejectionEvent) {
  publishClientTelemetry("unhandled_rejection", {
    errorType: event.reason instanceof Error
      ? event.reason.name
      : typeof event.reason,
  });
}

export function initializeClientTelemetry() {
  const target = telemetryWindow();
  if (!target || target.__synaravaTelemetryInitialized) return;
  target.__synaravaTelemetryInitialized = true;

  target.addEventListener(COMMERCE_EVENT_NAME, forwardCommerceEvent);
  target.addEventListener("error", captureClientError);
  target.addEventListener("unhandledrejection", captureUnhandledRejection);
}
