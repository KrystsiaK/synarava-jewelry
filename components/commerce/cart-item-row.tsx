"use client";

import Image from "next/image";
import Link from "next/link";
import { useActionState } from "react";

import {
  decreaseCartItemAction,
  increaseCartItemAction,
  removeCartItemAction,
  type CartItemActionState,
} from "@/app/[locale]/cart/actions";
import { useTranslations } from "@/lib/i18n/context";
import { localePath } from "@/lib/i18n/routing";
import { clarityEvent } from "@/lib/telemetry/clarity";
import { Tooltip } from "@/components/ui/tooltip";

const initialActionState: CartItemActionState = { ok: true };

type CartItemRowProps = {
  item: {
    id: string;
    slug: string;
    title: string;
    imageUrl: string;
    materialLine: string;
    quantity: number;
    maxQuantity?: number | null;
    price: string;
    total: string;
    wornTogetherWith?: string[];
  };
};

export function CartItemRow({ item }: CartItemRowProps) {
  const { t, locale } = useTranslations();
  const isAtStockLimit =
    item.maxQuantity != null && item.quantity >= item.maxQuantity;

  const [decreaseState, decreaseAction, isDecreasing] = useActionState(decreaseCartItemAction, initialActionState);
  const [increaseState, increaseAction, isIncreasing] = useActionState(increaseCartItemAction, initialActionState);
  const [removeState, removeAction, isRemoving] = useActionState(removeCartItemAction, initialActionState);
  const isBusy = isDecreasing || isIncreasing || isRemoving;
  const error = !removeState.ok
    ? removeState.error
    : !increaseState.ok
      ? increaseState.error
      : !decreaseState.ok
        ? decreaseState.error
        : null;

  return (
    <article data-component="CartItemRow" className="grid grid-cols-[6rem_minmax(0,1fr)] gap-x-4 gap-y-2 border-t border-stroke py-4 md:grid-cols-[8rem_minmax(0,1fr)_auto] md:gap-5 md:py-6" aria-busy={isBusy}>
      <Link href={localePath(locale, `/products/${item.slug}`)} className="relative row-span-2 aspect-[4/5] self-start overflow-hidden bg-stone-beige md:row-span-1">
        <Image
          alt={item.title}
          src={item.imageUrl}
          fill
          sizes="(min-width: 768px) 8rem, 6rem"
          className="object-cover"
        />
      </Link>

      <div className="space-y-3">
        <div>
          <p className="font-serif text-[1.5rem]">{item.title}</p>
          <p className="mt-1 text-sm leading-6 text-foreground/60">{item.materialLine}</p>
          {item.wornTogetherWith && item.wornTogetherWith.length > 0 ? (
            <p className="mt-2 text-sm leading-6 text-foreground/55">
              {t("cart.wornTogetherWith", { titles: item.wornTogetherWith.join(", ") })}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <form action={decreaseAction}>
            <input type="hidden" name="itemId" value={item.id} />
            <button
              type="submit"
              disabled={isBusy}
              aria-label={t("cart.decrease")}
              className="min-h-11 min-w-11 border border-stroke px-3 py-2 text-sm transition-colors hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span aria-hidden="true">−</span>
            </button>
          </form>

          <span className="label-caps min-w-8 text-center text-muted">{item.quantity}</span>

          {isAtStockLimit ? (
            <Tooltip content={t("cart.stockLimit")}>
              <button
                type="button"
                aria-label={t("cart.increase")}
                aria-disabled="true"
                className="min-h-11 min-w-11 cursor-not-allowed border border-stroke px-3 py-2 text-sm text-foreground/35"
              >
                <span aria-hidden="true">+</span>
              </button>
            </Tooltip>
          ) : (
            <form action={increaseAction}>
              <input type="hidden" name="itemId" value={item.id} />
              <button
                type="submit"
                disabled={isBusy}
                aria-label={t("cart.increase")}
                className="min-h-11 min-w-11 border border-stroke px-3 py-2 text-sm transition-colors hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span aria-hidden="true">+</span>
              </button>
            </form>
          )}

          <form
            action={removeAction}
            className="ml-2"
            onSubmit={() => {
              clarityEvent("remove_from_cart");
            }}
          >
            <input type="hidden" name="itemId" value={item.id} />
            <button type="submit" disabled={isBusy} className="label-caps text-muted transition-colors hover:text-accent disabled:cursor-not-allowed disabled:opacity-50">
              {t("cart.remove")}
            </button>
          </form>
        </div>

        {error ? (
          <p role="alert" className="text-sm text-couture-red">{error}</p>
        ) : null}
      </div>

      <div className="space-y-1 text-left md:text-right">
        {item.quantity > 1 ? <p className="label-caps text-muted">{item.price} {t("cart.each")}</p> : null}
        <p className="font-sans text-sm uppercase tracking-[0.14em]">{item.total}</p>
      </div>
    </article>
  );
}
