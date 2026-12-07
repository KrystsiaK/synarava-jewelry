"use client";

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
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
  const urlWithParam = searchParams.get("with");
  const [withParam, setWithParam] = useState<string | null>(urlWithParam);

  // Keep client state aligned with server navigation and back/forward.
  useEffect(() => {
    setWithParam(urlWithParam);
  }, [urlWithParam]);

  useEffect(() => {
    function syncFromUrl() {
      const params = new URLSearchParams(window.location.search);
      setWithParam(params.get("with"));
    }
    window.addEventListener("popstate", syncFromUrl);
    return () => window.removeEventListener("popstate", syncFromUrl);
  }, []);

  const partnerBySlug = useMemo(() => {
    const map = new Map<string, ProductPairingPartner>();
    for (const partner of partners) {
      map.set(partner.product.slug, partner);
      map.set(partner.product.sourceSlug, partner);
    }
    return map;
  }, [partners]);

  // URL is the single source of truth — no mirrored state / sync effect.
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
      // Retap clears.
      const resolved = selectedSlug === next ? null : next;

      setWithParam(resolved);
      const params = new URLSearchParams(window.location.search);
      if (resolved) params.set("with", resolved);
      else params.delete("with");
      const query = params.toString();
      const href = query ? `${pathname}?${query}` : pathname;
      window.history.replaceState(window.history.state, "", href);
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
