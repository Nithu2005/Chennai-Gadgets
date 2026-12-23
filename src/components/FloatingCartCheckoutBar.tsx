'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowRight, ShoppingBag } from 'lucide-react';
import { useCart } from '@/context/CartContext';
import { useStoreSettings } from '@/context/StoreSettingsContext';
import { formatINR } from '@/lib/format';
import { calculateOrderTotals } from '@/lib/pricing';

const HIDDEN_ROUTE_PREFIXES = [
  '/admin',
  '/cart',
  '/checkout',
  '/order',
  '/order-confirmation',
  '/my-orders',
  '/track-order',
];

/**
 * Compact floating multi-product bar shown whenever 1+ items are in cart,
 * so customers adding multiple products with `+` can review and pay together in 1 tap.
 */
export function FloatingCartCheckoutBar() {
  const pathname = usePathname();
  const settings = useStoreSettings();
  const { items, isHydrated, totalItems, isDrawerOpen, openDrawer } = useCart();

  if (
    !isHydrated ||
    totalItems === 0 ||
    isDrawerOpen ||
    HIDDEN_ROUTE_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  ) {
    return null;
  }

  const onlineEnabled = Boolean(settings.online_payment_enabled);
  const preview = calculateOrderTotals({
    items,
    settings,
    paymentMethod: onlineEnabled ? 'online' : 'cod',
  });

  return (
    <div className="fixed bottom-3 left-3 right-3 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-full sm:max-w-xl z-40 pointer-events-none">
      <div className="pointer-events-auto flex items-center justify-between gap-2.5 rounded-2xl border border-rg-border bg-rg-rosewood text-white px-3.5 py-2.5 shadow-2xl">
        <button
          type="button"
          onClick={openDrawer}
          className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-90 transition-opacity"
        >
          <span className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
            <ShoppingBag className="w-4 h-4 text-rg-footer-link" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-extrabold leading-tight truncate">
              {totalItems} {totalItems === 1 ? 'Product' : 'Products'} in Cart
            </p>
            <p className="text-[11px] text-white/85 truncate">
              {onlineEnabled ? 'Prepaid ' : 'Total '}
              <strong className="text-white">{formatINR(preview.total)}</strong>
              {preview.shippingCharge === 0 ? ' · Free Shipping' : ''}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={openDrawer}
            className="hidden xs:inline-flex px-2.5 py-2 rounded-xl border border-white/25 bg-white/10 hover:bg-white/20 text-[11px] font-bold whitespace-nowrap"
          >
            Cart
          </button>
          <Link
            href="/checkout"
            className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white text-xs font-extrabold whitespace-nowrap shadow-sm"
          >
            <span>Pay &amp; Order</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
