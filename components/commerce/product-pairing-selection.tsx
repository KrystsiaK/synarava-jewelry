"use client";

import {
  createContext,
  use,
  useCallback,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { usePathname, useSearchParams } from "next/navigation";

import type { ProductPairingPartner } from "@/lib/commerce/product-pairing-partners";
import type { ProductSummary } from "@/lib/content/catalog";

type ProductPairingSelectionContextValue = {
  product: ProductSummary;
  partners: ProductPairingPartner[];
  selectedPartner: ProductPairingPartner | null;
  selectPartner: (slug: string | null) => void;
};

const ProductPairingSelectionContext =
  createContext<ProductPairingSelectionContextValue | null>(null);

const pairingSearchParamListeners = new Set<() => void>();

function subscribePairingSearchParams(listener: () => void) {
  pairingSearchParamListeners.add(listener);
  window.addEventListener("popstate", listener);
  return () => {
    pairingSearchParamListeners.delete(listener);
    window.removeEventListener("popstate", listener);
  };
}

function readWithSearchParam() {
  return new URLSearchParams(window.location.search).get("with");
}

/** replaceState does not notify useSearchParams; publish after client URL writes. */
function publishPairingSearchParams() {
  for (const listener of pairingSearchParamListeners) {
    listener();
  }
}

export function ProductPairingSelectionProvider({
  product,
  partners,
  children,
}: {
  product: ProductSummary;
  partners: ProductPairingPartner[];
  children: ReactNode;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const withFromRouter = searchParams.get("with");

  const withParam = useSyncExternalStore(
    subscribePairingSearchParams,
    readWithSearchParam,
    () => withFromRouter,
  );

  const partnerBySlug = useMemo(() => {
    const map = new Map<string, ProductPairingPartner>();
    for (const partner of partners) {
      map.set(partner.product.slug, partner);
      map.set(partner.product.sourceSlug, partner);
    }
    return map;
  }, [partners]);

  const selectedSlug = useMemo(() => {
    if (!withParam) return null;
    const partner = partnerBySlug.get(withParam);
    return partner?.available ? partner.product.slug : null;
  }, [partnerBySlug, withParam]);

  const selectPartner = useCallback(
    (slug: string | null) => {
      const next =
        slug && partnerBySlug.get(slug)?.available
          ? partnerBySlug.get(slug)!.product.slug
          : null;
      const resolved = selectedSlug === next ? null : next;

      const params = new URLSearchParams(window.location.search);
      if (resolved) params.set("with", resolved);
      else params.delete("with");
      const query = params.toString();
      const href = query ? `${pathname}?${query}` : pathname;
      window.history.replaceState(window.history.state, "", href);
      publishPairingSearchParams();
    },
    [partnerBySlug, pathname, selectedSlug],
  );

  const selectedPartner = selectedSlug
    ? partnerBySlug.get(selectedSlug) ?? null
    : null;

  const value = useMemo(
    () => ({
      product,
      partners,
      selectedPartner: selectedPartner?.available ? selectedPartner : null,
      selectPartner,
    }),
    [partners, product, selectPartner, selectedPartner],
  );

  return (
    <ProductPairingSelectionContext value={value}>
      {children}
    </ProductPairingSelectionContext>
  );
}

/** Optional: null outside ProductPairingSelectionProvider. */
export function useOptionalProductPairingSelection() {
  return use(ProductPairingSelectionContext);
}