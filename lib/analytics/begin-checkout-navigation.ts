import {
  trackCommerceEvent,
  type CommerceEcommerce,
} from "@/lib/analytics/commerce";
import { metaInitiateCheckoutHoldMs } from "@/lib/telemetry/client";

type BeginCheckoutClickEvent = {
  preventDefault(): void;
  currentTarget: EventTarget;
};

function hrefFromTarget(target: EventTarget): string | null {
  if (!(target instanceof HTMLAnchorElement)) return null;
  const href = target.href?.trim();
  return href || null;
}

/**
 * Fire begin_checkout, then optionally hold navigation ≤300ms when Meta can
 * receive InitiateCheckout (fbq + marketing consent). No delay otherwise.
 */
export function handleBeginCheckoutNavigation(
  event: BeginCheckoutClickEvent,
  ecommerce: CommerceEcommerce,
  metadata: Record<string, unknown> = {},
) {
  trackCommerceEvent("begin_checkout", { ecommerce, metadata });
  const holdMs = metaInitiateCheckoutHoldMs();
  if (holdMs <= 0) return;

  const href = hrefFromTarget(event.currentTarget);
  if (!href) return;

  event.preventDefault();
  window.setTimeout(() => {
    window.location.assign(href);
  }, holdMs);
}
