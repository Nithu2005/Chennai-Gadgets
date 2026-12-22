'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bookmark, CreditCard, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import {
  ShippingCostDisplay,
  ShippingProgressBar,
} from '@/components/ShippingProgressBar';
import { useCart } from '@/context/CartContext';
import { useStoreSettings } from '@/context/StoreSettingsContext';
import { formatINR } from '@/lib/format';
import { calculateDualPricing, calculateOrderTotals } from '@/lib/pricing';
import { getProductCanonicalPath } from '@/lib/validation/product';

export function CartDrawer() {
  const pathname = usePathname();
  const settings = useStoreSettings();
  const {
    items,
    isDrawerOpen,
    totalItems,
    closeDrawer,
    updateQuantity,
    removeItem,
    saveForLater,
    clearCart,
  } = useCart();

  if (pathname.startsWith('/admin') || !isDrawerOpen) {
    return null;
  }

  const onlinePreview = calculateOrderTotals({
    items,
    settings,
    paymentMethod: 'online',
  });

  const codPreview = calculateOrderTotals({
    items,
    settings,
    paymentMethod: 'cod',
  });

  const onlineEnabled = Boolean(settings.online_payment_enabled);
  const activePreview = onlineEnabled ? onlinePreview : codPreview;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping Cart"
    >
      <div
        className="fixed inset-0 bg-rg-rosewood/40 backdrop-blur-xs"
        onClick={closeDrawer}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-md bg-white h-full shadow-2xl flex flex-col text-rg-rosewood">
        <div className="flex items-center justify-between px-5 py-4 border-b border-rg-border">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-rg-accent" />
            <h2 className="font-heading text-lg font-bold text-rg-rosewood">
              Your Cart ({totalItems})
            </h2>
          </div>
          <button
            type="button"
            onClick={closeDrawer}
            aria-label="Close cart"
            className="p-2 rounded-full text-rg-muted-on-white hover:bg-rg-tile"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <div className="w-16 h-16 rounded-2xl bg-rg-tile text-rg-accent flex items-center justify-center mb-4">
                <ShoppingBag className="w-8 h-8" />
              </div>
              <p className="text-base font-bold text-rg-rosewood">Your cart is empty</p>
              <p className="text-sm text-rg-muted-on-white mt-1 max-w-xs">
                Add watches, earbuds, headphones or home gadgets to enjoy 25% OFF on prepaid orders!
              </p>
              <Link
                href="/shop"
                onClick={closeDrawer}
                className="mt-5 px-5 py-2.5 rounded-xl bg-rg-primary text-white text-sm font-semibold hover:bg-rg-primary-hover"
              >
                Explore Gadgets
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              {items.map(({ product, quantity }) => (
                <div
                  key={product.id}
                  className="flex gap-3.5 p-3 rounded-2xl border border-rg-border bg-white shadow-xs"
                >
                  <Link
                    href={getProductCanonicalPath(product)}
                    onClick={closeDrawer}
                    className="relative w-20 h-20 rounded-xl overflow-hidden bg-white border border-rg-border/60 shrink-0 p-1"
                  >
                    <Image
                      src={product.image_url}
                      alt={product.name}
                      fill
                      sizes="80px"
                      className="object-contain p-1"
                    />
                  </Link>

                  <div className="flex-1 min-w-0">
                    <Link
                      href={getProductCanonicalPath(product)}
                      onClick={closeDrawer}
                      className="text-sm font-semibold text-rg-rosewood line-clamp-2 hover:text-rg-accent"
                    >
                      {product.name}
                    </Link>
                    {(() => {
                      const dual = calculateDualPricing(product.price, settings, product.category);
                      return (
                        <div className="mt-1 flex items-baseline gap-2 flex-wrap text-xs">
                          <span className="font-semibold text-rg-muted-on-white">
                            COD: {formatINR(dual.codPrice)}
                          </span>
                          {dual.isEligible && (
                            <span className="font-extrabold text-emerald-700">
                              Prepaid: {formatINR(dual.prepaidPrice)}
                            </span>
                          )}
                        </div>
                      );
                    })()}

                    <div className="flex items-center justify-between mt-2.5 gap-2">
                      <div className="inline-flex items-center rounded-lg border border-rg-border bg-rg-blush">
                        <button
                          type="button"
                          onClick={() => updateQuantity(product.id, quantity - 1)}
                          aria-label={`Decrease quantity of ${product.name}`}
                          className="p-1.5 text-rg-rosewood hover:bg-rg-tile rounded-l-lg"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="px-2.5 text-xs font-bold text-rg-rosewood">
                          {quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(product.id, quantity + 1)}
                          aria-label={`Increase quantity of ${product.name}`}
                          className="p-1.5 text-rg-rosewood hover:bg-rg-tile rounded-r-lg"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => saveForLater(product.id)}
                          title="Save for later"
                          className="p-1.5 text-rg-muted-on-white hover:text-rg-accent"
                        >
                          <Bookmark className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeItem(product.id)}
                          aria-label={`Remove ${product.name}`}
                          className="p-1.5 text-rg-muted-on-white hover:text-red-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {items.length > 0 && (
          <div className="border-t border-rg-border p-5 bg-rg-blush/80 space-y-3">
            <ShippingProgressBar
              productSubtotalAfterDiscounts={activePreview.productSubtotalAfterDiscounts}
              freeShippingLimit={activePreview.freeShippingLimit}
              shippingCharge={activePreview.shippingCharge}
              amountForFreeShipping={activePreview.amountForFreeShipping}
            />
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-rg-muted-on-white">
                <span>Subtotal</span>
                <span className="font-bold text-rg-rosewood">{formatINR(activePreview.subtotal)}</span>
              </div>
              {onlineEnabled && activePreview.prepaidDiscount > 0 && (
                <div className="flex justify-between text-emerald-700 font-bold">
                  <span>Prepaid {settings.prepaid_discount_percent}% OFF Savings</span>
                  <span>-{formatINR(activePreview.prepaidDiscount)}</span>
                </div>
              )}
              <div className="flex justify-between text-rg-muted-on-white">
                <span>Shipping</span>
                <ShippingCostDisplay
                  configuredShippingCharge={settings.shipping_charge}
                  appliedShippingCharge={activePreview.shippingCharge}
                />
              </div>
              <div className="flex justify-between items-center pt-1 text-sm font-extrabold text-rg-rosewood">
                <span>{onlineEnabled ? 'Prepaid Total' : 'Total'}</span>
                <span className="text-lg text-emerald-700">
                  {formatINR(activePreview.total)}
                </span>
              </div>
            </div>

            <Link
              href="/checkout"
              onClick={closeDrawer}
              className="flex items-center justify-center gap-2 w-full min-h-[44px] py-3 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white font-bold text-sm shadow-sm transition-colors"
            >
              <CreditCard className="w-4 h-4" />
              <span>
                {onlineEnabled && activePreview.prepaidDiscount > 0
                  ? `Proceed to Checkout (Save ${formatINR(activePreview.prepaidDiscount)} Online)`
                  : 'Proceed to Checkout'}
              </span>
            </Link>

            <div className="flex items-center justify-between gap-2 pt-1">
              <Link
                href="/cart"
                onClick={closeDrawer}
                className="text-xs font-semibold text-rg-accent hover:underline"
              >
                View full cart &amp; coupons
              </Link>
              <button
                type="button"
                onClick={clearCart}
                className="text-xs font-medium text-rg-muted-on-white hover:text-red-600"
              >
                Clear cart
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
