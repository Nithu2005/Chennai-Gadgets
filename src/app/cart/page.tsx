'use client';

import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowLeft,
  BadgePercent,
  Bookmark,
  CreditCard,
  Loader2,
  Minus,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
} from 'lucide-react';
import {
  ShippingCostDisplay,
  ShippingProgressBar,
} from '@/components/ShippingProgressBar';
import { StoreHeader } from '@/components/StoreHeader';
import { TrustFooter } from '@/components/TrustFooter';
import { useCart } from '@/context/CartContext';
import { useStoreSettings } from '@/context/StoreSettingsContext';
import { formatINR } from '@/lib/format';
import { calculateDualPricing, calculateOrderTotals } from '@/lib/pricing';
import { getProductCanonicalPath } from '@/lib/validation/product';
import type { Coupon, PaymentMethod } from '@/types/store';

export default function CartPage() {
  const settings = useStoreSettings();
  const {
    items,
    savedItems,
    isHydrated,
    totalItems,
    updateQuantity,
    removeItem,
    saveForLater,
    moveToCartFromSaved,
    removeSavedItem,
    clearCart,
  } = useCart();

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponMessage, setCouponMessage] = useState<string | null>(null);
  const onlineEnabled = Boolean(settings.online_payment_enabled);
  const [paymentPreview, setPaymentPreview] = useState<PaymentMethod>(
    onlineEnabled ? 'online' : 'cod'
  );

  useEffect(() => {
    if (!onlineEnabled && paymentPreview === 'online') {
      setPaymentPreview('cod');
    }
  }, [onlineEnabled, paymentPreview]);

  useEffect(() => {
    try {
      const savedCode = window.localStorage.getItem('cg_coupon_code');
      if (savedCode) setCouponInput(savedCode);
    } catch {
      // Ignore
    }
  }, []);

  const totals = useMemo(
    () =>
      calculateOrderTotals({
        items,
        coupon: appliedCoupon,
        settings,
        paymentMethod: paymentPreview,
      }),
    [items, appliedCoupon, settings, paymentPreview]
  );

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setCouponMessage(null);
    setCouponLoading(true);
    try {
      const preCoupon = calculateOrderTotals({
        items,
        coupon: null,
        settings,
        paymentMethod: paymentPreview,
      });
      const res = await fetch('/api/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: couponInput,
          subtotal: preCoupon.productSubtotalAfterDiscounts,
          isOnline: paymentPreview === 'online',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAppliedCoupon(null);
        setCouponMessage(data.error || 'Invalid coupon.');
        return;
      }
      setAppliedCoupon(data.coupon as Coupon);
      setCouponMessage(
        data.notice
          ? `Coupon ${data.coupon.code} applied! (${data.notice})`
          : `Coupon ${data.coupon.code} applied!`
      );
      try {
        window.localStorage.setItem('cg_coupon_code', data.coupon.code);
      } catch {
        // Ignore
      }
    } catch {
      setCouponMessage('Network error validating coupon.');
    } finally {
      setCouponLoading(false);
    }
  };

  const removeCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput('');
    setCouponMessage(null);
    try {
      window.localStorage.removeItem('cg_coupon_code');
    } catch {
      // Ignore
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-rg-blush text-rg-rosewood">
      <StoreHeader />

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-8">
        <div className="flex items-center justify-between gap-4">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-rg-accent hover:underline mb-2"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Continue Shopping</span>
            </Link>
            <h1 className="font-heading text-2xl sm:text-3xl font-bold text-rg-rosewood">
              Shopping Cart ({totalItems})
            </h1>
          </div>
          {items.length > 0 && (
            <button
              type="button"
              onClick={clearCart}
              className="text-xs sm:text-sm font-semibold text-rg-muted hover:text-red-600"
            >
              Clear Cart
            </button>
          )}
        </div>

        {!isHydrated ? (
          <div className="space-y-4">
            {[1, 2].map((n) => (
              <div key={n} className="h-28 rounded-2xl bg-rg-tile animate-pulse" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-rg-border bg-white p-10 text-center">
            <div className="w-16 h-16 rounded-2xl bg-rg-tile text-rg-accent flex items-center justify-center mx-auto mb-4">
              <ShoppingBag className="w-8 h-8" />
            </div>
            <h2 className="font-heading text-lg font-bold text-rg-rosewood">Your cart is empty</h2>
            <p className="text-sm text-rg-muted-on-white mt-1">
              Add gadgets to enjoy {settings.prepaid_discount_percent}% OFF on online payment or pay with Cash on Delivery.
            </p>
            <Link
              href="/shop"
              className="inline-block mt-5 px-6 py-3 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white text-sm font-bold"
            >
              Explore Gadgets
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Cart Items List */}
            <div className="lg:col-span-7 space-y-3.5">
              {items.map(({ product, quantity }) => (
                <div
                  key={product.id}
                  className="flex gap-4 p-4 rounded-2xl border border-rg-border bg-white shadow-xs"
                >
                  <Link
                    href={getProductCanonicalPath(product)}
                    className="relative w-24 h-24 rounded-xl overflow-hidden bg-white border border-rg-border/60 shrink-0 p-1"
                  >
                    <Image
                      src={product.image_url}
                      alt={product.name}
                      fill
                      sizes="96px"
                      className="object-contain p-1"
                    />
                  </Link>

                  <div className="flex-1 min-w-0">
                    <Link
                      href={getProductCanonicalPath(product)}
                      className="text-sm sm:text-base font-bold text-rg-rosewood line-clamp-2 hover:text-rg-accent"
                    >
                      {product.name}
                    </Link>
                    <p className="text-xs text-rg-muted-on-white mt-0.5">
                      COD: {formatINR(product.price)} each
                      {(() => {
                        const dual = calculateDualPricing(product.price, settings, product.category);
                        return dual.isEligible
                          ? ` · Prepaid: ${formatINR(dual.prepaidPrice)} (${dual.discountPercent}% OFF)`
                          : '';
                      })()}
                    </p>

                    <div className="flex items-center justify-between flex-wrap gap-2 mt-3">
                      <div className="inline-flex items-center rounded-xl border border-rg-border bg-rg-blush">
                        <button
                          type="button"
                          onClick={() => updateQuantity(product.id, quantity - 1)}
                          aria-label={`Decrease quantity of ${product.name}`}
                          className="p-2 text-rg-rosewood hover:bg-rg-tile rounded-l-xl"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="px-3 text-sm font-bold text-rg-rosewood">
                          {quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(product.id, quantity + 1)}
                          aria-label={`Increase quantity of ${product.name}`}
                          className="p-2 text-rg-rosewood hover:bg-rg-tile rounded-r-xl"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="text-base font-extrabold text-rg-accent">
                          {formatINR(product.price * quantity)}
                        </span>
                        <button
                          type="button"
                          onClick={() => saveForLater(product.id)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-rg-muted-on-white hover:text-rg-accent"
                        >
                          <Bookmark className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Save</span>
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

            {/* Price Breakdown & Checkout Options */}
            <aside className="lg:col-span-5 rounded-2xl border border-rg-border bg-white p-5 sm:p-6 space-y-4">
              <h2 className="font-heading text-lg font-bold text-rg-rosewood">Price Breakdown</h2>

              <ShippingProgressBar
                productSubtotalAfterDiscounts={totals.productSubtotalAfterDiscounts}
                freeShippingLimit={totals.freeShippingLimit}
                shippingCharge={totals.shippingCharge}
                amountForFreeShipping={totals.amountForFreeShipping}
              />

              {/* Coupon Form */}
              <form onSubmit={handleApplyCoupon} className="space-y-1.5">
                <label className="block text-xs font-bold text-rg-rosewood">
                  Have a coupon?
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Tag className="w-3.5 h-3.5 text-rg-muted-on-white absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder="Enter coupon code"
                      className="w-full pl-8 pr-3 py-2 rounded-xl border border-rg-border bg-rg-blush/50 text-xs font-semibold uppercase text-rg-rosewood"
                    />
                  </div>
                  {appliedCoupon ? (
                    <button
                      type="button"
                      onClick={removeCoupon}
                      className="px-3 py-2 rounded-xl border border-red-200 bg-red-50 text-red-600 text-xs font-bold"
                    >
                      Remove
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={couponLoading}
                      className="px-4 py-2 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white text-xs font-bold inline-flex items-center gap-1"
                    >
                      {couponLoading && <Loader2 className="w-3 h-3 animate-spin" />}
                      <span>Apply</span>
                    </button>
                  )}
                </div>
                {couponMessage && (
                  <p
                    className={`text-xs font-medium ${
                      appliedCoupon ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {couponMessage}
                  </p>
                )}
              </form>

              {/* Toggle Preview: Online Prepaid vs COD (shown only when online payments are enabled) */}
              {onlineEnabled && (
                <div className="grid grid-cols-2 gap-2 rounded-xl bg-rg-blush p-1 border border-rg-border text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setPaymentPreview('online')}
                    className={`py-2 rounded-lg transition-colors ${
                      paymentPreview === 'online'
                        ? 'bg-rg-primary text-white'
                        : 'text-rg-muted-on-white'
                    }`}
                  >
                    Pay Online ({settings.prepaid_discount_percent}% OFF)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentPreview('cod')}
                    className={`py-2 rounded-lg transition-colors ${
                      paymentPreview === 'cod'
                        ? 'bg-rg-primary text-white'
                        : 'text-rg-muted-on-white'
                    }`}
                  >
                    Cash on Delivery
                  </button>
                </div>
              )}

              <div className="space-y-2 text-sm border-b border-rg-border pb-4">
                <div className="flex justify-between text-rg-muted-on-white">
                  <span>Subtotal ({totalItems} items)</span>
                  <span>{formatINR(totals.subtotal)}</span>
                </div>
                {totals.prepaidDiscount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-bold">
                    <span>Prepaid Discount ({settings.prepaid_discount_percent}%)</span>
                    <span>-{formatINR(totals.prepaidDiscount)}</span>
                  </div>
                )}
                {totals.couponDiscount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>Coupon ({appliedCoupon?.code})</span>
                    <span>-{formatINR(totals.couponDiscount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-rg-muted-on-white">
                  <span>Shipping</span>
                  <ShippingCostDisplay
                    configuredShippingCharge={settings.shipping_charge}
                    appliedShippingCharge={totals.shippingCharge}
                  />
                </div>
              </div>

              {totals.totalSavings > 0 && (
                <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-bold text-emerald-800">
                  <BadgePercent className="w-4 h-4 shrink-0" />
                  <span>You save {formatINR(totals.totalSavings)} when paying online!</span>
                </div>
              )}

              <div className="flex justify-between items-center">
                <span className="text-base font-bold text-rg-rosewood">Total Payable</span>
                <span className="text-2xl font-extrabold text-rg-accent">
                  {formatINR(totals.total)}
                </span>
              </div>

              <Link
                href="/checkout"
                className="flex items-center justify-center gap-2 w-full min-h-[44px] py-3.5 px-5 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white font-bold text-sm sm:text-base shadow-sm transition-colors"
              >
                <CreditCard className="w-5 h-5" />
                <span>Proceed to Checkout</span>
              </Link>

              <p className="text-[11px] text-center text-rg-muted-on-white">
                Choose Pay Online ({settings.prepaid_discount_percent}% OFF) or Cash on Delivery at checkout.
              </p>
            </aside>
          </div>
        )}

        {/* Saved for Later Section */}
        {savedItems.length > 0 && (
          <section className="space-y-4 pt-4 border-t border-rg-border">
            <h2 className="font-heading text-lg font-bold text-rg-rosewood">
              Saved for Later ({savedItems.length})
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {savedItems.map((prod) => (
                <div
                  key={prod.id}
                  className="flex gap-3 p-3 rounded-2xl border border-rg-border bg-white"
                >
                  <div className="relative w-16 h-16 rounded-xl border border-rg-border/60 shrink-0 p-1">
                    <Image
                      src={prod.image_url}
                      alt={prod.name}
                      fill
                      sizes="64px"
                      className="object-contain"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-rg-rosewood line-clamp-2">
                      {prod.name}
                    </p>
                    <p className="text-sm font-extrabold text-rg-accent mt-0.5">
                      {formatINR(prod.price)}
                    </p>
                    <div className="flex items-center gap-3 mt-2 text-xs font-bold">
                      <button
                        type="button"
                        onClick={() => moveToCartFromSaved(prod.id)}
                        className="text-rg-accent hover:underline"
                      >
                        Move to Cart
                      </button>
                      <button
                        type="button"
                        onClick={() => removeSavedItem(prod.id)}
                        className="text-rg-muted-on-white hover:text-red-600"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      <TrustFooter />
    </div>
  );
}
