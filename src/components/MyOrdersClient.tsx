'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Gift,
  Loader2,
  Package,
  Plus,
  Printer,
  Search,
  ShoppingBag,
  Star,
  Truck,
} from 'lucide-react';
import { ProductReviewFormBox } from '@/components/ProductReviewFormBox';
import { StoreHeader } from '@/components/StoreHeader';
import { WhatsAppIcon } from '@/components/StoreLogo';
import { TrustFooter } from '@/components/TrustFooter';
import { useStoreSettings } from '@/context/StoreSettingsContext';
import { formatINR } from '@/lib/format';
import {
  buildCustomerWhatsAppInvoiceHref,
  cleanIndianMobile10,
} from '@/lib/orders/invoice-and-label';
import {
  loadMyOrderReceipts,
  saveMyOrderReceipt,
} from '@/lib/orders/my-orders-storage';
import {
  isOnlinePaymentMethod,
  normalizeOrderStatus,
  ORDER_STATUS_LABELS,
} from '@/lib/pricing';
import type { Coupon, OrderItemSnapshot, StoreSettings } from '@/types/store';

interface MyOrderView {
  id: string;
  order_number: string;
  customer_name: string;
  customer_phone: string;
  customer_email?: string;
  shipping_address: string;
  city: string;
  state: string;
  pincode: string;
  items: OrderItemSnapshot[];
  subtotal: number;
  coupon_code?: string;
  coupon_discount?: number;
  prepaid_discount?: number;
  discount_amount?: number;
  shipping_charge?: number;
  delivery_charge?: number;
  total_amount: number;
  total?: number;
  payment_method: string;
  payment_status: string;
  order_status: string;
  courier_name?: string | null;
  tracking_number?: string | null;
  trackingUrl?: string | null;
  estimated_delivery_date?: string | null;
  created_at: string;
  receiptToken?: string;
  earnedCoupon?: Coupon | null;
}

function formatISTShort(iso: string): string {
  try {
    return (
      new Intl.DateTimeFormat('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
        timeZone: 'Asia/Kolkata',
      }).format(new Date(iso)) + ' IST'
    );
  } catch {
    return iso;
  }
}

export function MyOrdersClient({
  initialSettings,
}: {
  initialSettings?: StoreSettings;
}) {
  const ctxSettings = useStoreSettings();
  const settings = initialSettings ?? ctxSettings;

  const [orders, setOrders] = useState<MyOrderView[]>([]);
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);
  const [signedInPhone, setSignedInPhone] = useState<string | null>(null);
  const [activeReviewKey, setActiveReviewKey] = useState<string | null>(null);
  const [reviewedProductIds, setReviewedProductIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Add / find an order from another phone or cleared browser storage
  const [showFindForm, setShowFindForm] = useState(false);
  const [lookupOrderNumber, setLookupOrderNumber] = useState('');
  const [lookupPhone, setLookupPhone] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupMsg, setLookupMsg] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [isMobileDevice, setIsMobileDevice] = useState(false);
  const [siteOrigin, setSiteOrigin] = useState('');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setSiteOrigin(window.location.origin);
      setIsMobileDevice(/Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent));
      try {
        const stored = JSON.parse(
          window.localStorage.getItem('cg_reviewed_products_v1') || '[]'
        ) as string[];
        if (Array.isArray(stored)) setReviewedProductIds(stored);
      } catch {
        // Ignore
      }
    }
  }, []);

  const fetchOrders = async () => {
    setLoading(true);
    setError(null);
    try {
      const savedReceipts = loadMyOrderReceipts();
      const res = await fetch('/api/orders/my-orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ receipts: savedReceipts }),
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not load orders right now.');
        return;
      }
      const fetched = Array.isArray(data.orders) ? (data.orders as MyOrderView[]) : [];
      setOrders(fetched);
      setSignedInEmail(
        typeof data.signedInEmail === 'string' ? data.signedInEmail : null
      );
      setSignedInPhone(
        typeof data.signedInPhone === 'string' ? data.signedInPhone : null
      );

      // Sync any account-matched receipts locally so they remain accessible immediately
      for (const ord of fetched) {
        if (ord.order_number && ord.receiptToken) {
          saveMyOrderReceipt({
            orderNumber: ord.order_number,
            receiptToken: ord.receiptToken,
            phone: ord.customer_phone,
          });
        }
      }
    } catch {
      setError('Network error loading your orders. Please refresh and try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchOrders();
    const onLoggedIn = () => void fetchOrders();
    window.addEventListener('cg-customer-logged-in', onLoggedIn);
    return () => window.removeEventListener('cg-customer-logged-in', onLoggedIn);
  }, []);

  const handleLookupOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupMsg(null);
    setLookupLoading(true);
    try {
      const savedReceipts = loadMyOrderReceipts();
      const res = await fetch('/api/orders/my-orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          receipts: savedReceipts,
          lookupOrderNumber,
          lookupPhone,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLookupMsg({ type: 'err', text: data.error || 'Lookup failed.' });
        return;
      }
      if (data.lookupError) {
        setLookupMsg({ type: 'err', text: data.lookupError });
        return;
      }
      if (data.newlyVerifiedReceipt) {
        saveMyOrderReceipt(data.newlyVerifiedReceipt);
        setLookupMsg({
          type: 'ok',
          text: `Order ${data.newlyVerifiedReceipt.orderNumber} added to My Orders.`,
        });
        setLookupOrderNumber('');
        setLookupPhone('');
      }
      if (Array.isArray(data.orders)) {
        setOrders(data.orders as MyOrderView[]);
      }
    } catch {
      setLookupMsg({ type: 'err', text: 'Network error finding order.' });
    } finally {
      setLookupLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-rg-blush text-rg-rosewood">
      <StoreHeader announcements={settings.announcements} />

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
        <nav className="text-xs sm:text-sm text-rg-muted flex items-center gap-2">
          <Link href="/" className="font-semibold text-rg-accent hover:underline">
            Home
          </Link>
          <span>/</span>
          <span className="text-rg-rosewood font-medium">My Orders</span>
        </nav>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-heading text-2xl sm:text-3xl font-bold text-rg-rosewood inline-flex items-center gap-2">
              <Package className="w-6 h-6 text-rg-accent shrink-0" />
              <span>My Orders</span>
            </h1>
            <p className="text-xs sm:text-sm text-rg-muted-on-white mt-0.5">
              {signedInPhone
                ? `Showing orders for +91 ${signedInPhone}${signedInEmail ? ` · ${signedInEmail}` : ''} and this device.`
                : signedInEmail
                  ? `Showing orders linked to ${signedInEmail} and this device.`
                  : 'View your ordered products, delivery dates, invoices, and rate each product.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowFindForm((prev) => !prev)}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rg-border bg-white hover:bg-rg-tile text-xs font-bold text-rg-rosewood transition-colors"
            >
              <Search className="w-3.5 h-3.5 text-rg-accent" />
              <span>Find / Add Order</span>
            </button>
            <Link
              href="/shop"
              className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white text-xs font-bold transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Shop More Products</span>
            </Link>
          </div>
        </div>

        {/* Find Order Form */}
        {showFindForm && (
          <form
            onSubmit={handleLookupOrder}
            className="rounded-2xl border border-rg-border bg-white p-4 sm:p-5 space-y-3 shadow-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs sm:text-sm font-bold text-rg-rosewood">
                Ordered from another phone or browser? Add it here:
              </p>
              <Link
                href="/account"
                className="text-xs font-bold text-rg-accent hover:underline"
              >
                Or sign in with Email →
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                required
                value={lookupOrderNumber}
                onChange={(e) => setLookupOrderNumber(e.target.value.toUpperCase())}
                placeholder="Order ID (e.g. CG-10001)"
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-rg-border bg-rg-blush/40 text-sm text-rg-rosewood uppercase"
              />
              <input
                type="tel"
                inputMode="numeric"
                required
                maxLength={10}
                value={lookupPhone}
                onChange={(e) =>
                  setLookupPhone(e.target.value.replace(/\D/g, '').slice(0, 10))
                }
                placeholder="10-digit Mobile Number"
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-rg-border bg-rg-blush/40 text-sm text-rg-rosewood"
              />
              <button
                type="submit"
                disabled={lookupLoading}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white text-sm font-bold disabled:opacity-60"
              >
                {lookupLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Search className="w-4 h-4" />
                )}
                <span>Add to My Orders</span>
              </button>
            </div>
            {lookupMsg && (
              <p
                className={`text-xs font-semibold inline-flex items-center gap-1.5 ${
                  lookupMsg.type === 'ok' ? 'text-emerald-700' : 'text-red-600'
                }`}
              >
                {lookupMsg.type === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <AlertCircle className="w-4 h-4" />
                )}
                <span>{lookupMsg.text}</span>
              </p>
            )}
          </form>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs sm:text-sm text-red-700 flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="space-y-4">
            <div className="h-44 rounded-2xl bg-rg-tile animate-pulse" />
            <div className="h-44 rounded-2xl bg-rg-tile animate-pulse" />
          </div>
        ) : orders.length === 0 ? (
          <div className="rounded-2xl border border-rg-border bg-white p-8 sm:p-12 text-center space-y-4 shadow-xs">
            <ShoppingBag className="w-12 h-12 text-rg-accent mx-auto" />
            <div className="space-y-1">
              <h2 className="font-heading text-xl font-bold text-rg-rosewood">
                No orders saved on this device yet
              </h2>
              <p className="text-xs sm:text-sm text-rg-muted-on-white max-w-md mx-auto">
                Orders you place automatically appear here with product photos, expected delivery dates, and invoice details. Already placed an order? Tap &ldquo;Find / Add Order&rdquo; above!
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <Link
                href="/shop"
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white text-sm font-bold"
              >
                <span>Browse Products</span>
              </Link>
              <button
                type="button"
                onClick={() => setShowFindForm(true)}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-rg-border bg-rg-blush hover:bg-rg-tile text-sm font-bold text-rg-rosewood"
              >
                <Search className="w-4 h-4" />
                <span>Find Order by ID &amp; Mobile</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {orders.map((ord) => {
              const items = Array.isArray(ord.items) ? ord.items : [];
              const normStatus = normalizeOrderStatus(ord.order_status);
              const isOnline = isOnlinePaymentMethod(ord.payment_method);
              const totalPayable = ord.total_amount ?? ord.total ?? 0;
              const deliveryFee = ord.delivery_charge ?? ord.shipping_charge ?? 0;
              const totalDiscount =
                ord.discount_amount ??
                (ord.prepaid_discount || 0) + (ord.coupon_discount || 0);
              const cleanPhone = cleanIndianMobile10(ord.customer_phone);
              const waInvoiceHref = buildCustomerWhatsAppInvoiceHref(ord, {
                isMobile: isMobileDevice,
                siteUrl: siteOrigin || undefined,
              });

              return (
                <article
                  key={ord.id}
                  className="rounded-2xl border border-rg-border bg-white p-4 sm:p-6 space-y-4 shadow-xs"
                >
                  {/* Order Top Header */}
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-rg-border">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-base sm:text-lg font-extrabold text-rg-rosewood">
                          {ord.order_number}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-rg-tile text-rg-accent text-[11px] font-extrabold uppercase">
                          {ORDER_STATUS_LABELS[normStatus]}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase ${
                            ord.payment_status === 'paid' ||
                            ord.payment_status === 'cod_collected'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {isOnline
                            ? ord.payment_status === 'paid'
                              ? 'Paid Online'
                              : `Online · ${ord.payment_status}`
                            : 'Cash on Delivery'}
                        </span>
                      </div>
                      <p className="text-[11px] text-rg-muted-on-white mt-1">
                        Ordered on {formatISTShort(ord.created_at)}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-xs text-rg-muted-on-white">Order Total</p>
                      <p className="text-lg font-extrabold text-rg-accent">
                        {formatINR(totalPayable)}
                      </p>
                    </div>
                  </div>

                  {/* Delivered / Order Received Rating Prompt Banner */}
                  {normStatus === 'delivered' && (
                    <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-extrabold text-emerald-800">
                        <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                        <span>Order Received! Give star rating &amp; upload product photos below.</span>
                      </span>
                    </div>
                  )}

                  {/* Ordered Products List */}
                  <div className="space-y-2.5">
                    <p className="text-xs font-extrabold uppercase tracking-wide text-rg-muted-on-white">
                      Products Ordered ({items.reduce((s, i) => s + (i.quantity || 1), 0)})
                    </p>
                    <div className="divide-y divide-rg-border/60 rounded-xl border border-rg-border/70 bg-rg-blush/35 px-3">
                      {items.map((item, idx) => {
                        const rowKey = `${ord.id}:${item.product_id}:${idx}`;
                        const isReviewOpen = activeReviewKey === rowKey;
                        const isReviewed = reviewedProductIds.includes(item.product_id);
                        return (
                          <div key={`${item.product_id}-${idx}`} className="py-2.5 space-y-2.5">
                            <div className="flex items-center gap-3">
                              <div className="relative w-14 h-14 rounded-lg bg-white border border-rg-border/60 shrink-0 p-1 overflow-hidden">
                                {item.image_url ? (
                                  <Image
                                    src={item.image_url}
                                    alt={item.name}
                                    fill
                                    sizes="56px"
                                    className="object-contain"
                                  />
                                ) : (
                                  <Package className="w-6 h-6 text-rg-muted m-auto" />
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <Link
                                  href={`/product/${encodeURIComponent(item.product_id)}`}
                                  className="text-xs sm:text-sm font-bold text-rg-rosewood hover:text-rg-accent line-clamp-2"
                                >
                                  {item.name}
                                </Link>
                                <p className="text-[11px] text-rg-muted-on-white mt-0.5">
                                  Qty: <strong>{item.quantity}</strong> ×{' '}
                                  {formatINR(item.price)}
                                  {isOnline &&
                                  typeof item.prepaid_price === 'number' &&
                                  item.prepaid_price < item.price
                                    ? ` (Prepaid ${formatINR(item.prepaid_price)} each)`
                                    : ''}
                                </p>
                              </div>
                              <div className="text-right shrink-0 space-y-1">
                                <p className="text-xs sm:text-sm font-extrabold text-rg-rosewood">
                                  {formatINR(item.price * item.quantity)}
                                </p>
                                {item.product_id && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setActiveReviewKey(isReviewOpen ? null : rowKey)
                                    }
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                                      isReviewed
                                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                        : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300'
                                    }`}
                                  >
                                    <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                                    <span>
                                      {isReviewed
                                        ? 'Reviewed ✓'
                                        : isReviewOpen
                                          ? 'Close'
                                          : 'Rate & Photo'}
                                    </span>
                                  </button>
                                )}
                              </div>
                            </div>

                            {isReviewOpen && item.product_id && (
                              <ProductReviewFormBox
                                productId={item.product_id}
                                productName={item.name}
                                defaultCustomerName={ord.customer_name}
                                onSubmitted={() => {
                                  setReviewedProductIds((prev) =>
                                    prev.includes(item.product_id)
                                      ? prev
                                      : [...prev, item.product_id]
                                  );
                                  window.setTimeout(() => setActiveReviewKey(null), 1000);
                                }}
                                onCancel={() => setActiveReviewKey(null)}
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Delivery, Pricing Summary & Coupon */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="rounded-xl bg-rg-blush/60 border border-rg-border/70 p-3 space-y-1">
                      <p className="font-bold text-rg-rosewood">
                        Delivery Address ({cleanPhone})
                      </p>
                      <p className="text-rg-muted-on-white leading-relaxed">
                        {ord.customer_name}, {ord.shipping_address}, {ord.city},{' '}
                        {ord.state} - <strong>{ord.pincode}</strong>
                      </p>
                      {ord.estimated_delivery_date && (
                        <p className="inline-flex items-center gap-1.5 text-emerald-700 font-bold pt-1">
                          <Truck className="w-3.5 h-3.5" />
                          <span>Expected by {ord.estimated_delivery_date}</span>
                        </p>
                      )}
                      {ord.tracking_number && (
                        <p className="pt-1 text-rg-rosewood font-semibold">
                          Tracking:{' '}
                          <span className="font-mono font-bold">
                            {ord.courier_name ? `${ord.courier_name} · ` : ''}
                            {ord.tracking_number}
                          </span>
                          {ord.trackingUrl && (
                            <>
                              {' '}
                              <a
                                href={ord.trackingUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-0.5 text-rg-accent underline ml-1"
                              >
                                <span>Track</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            </>
                          )}
                        </p>
                      )}
                    </div>

                    <div className="rounded-xl bg-rg-blush/60 border border-rg-border/70 p-3 space-y-1">
                      <div className="flex justify-between text-rg-muted-on-white">
                        <span>Subtotal</span>
                        <span>{formatINR(ord.subtotal)}</span>
                      </div>
                      {totalDiscount > 0 && (
                        <div className="flex justify-between text-emerald-700 font-bold">
                          <span>Discount / Savings</span>
                          <span>-{formatINR(totalDiscount)}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-rg-muted-on-white">
                        <span>Shipping</span>
                        <span>
                          {deliveryFee === 0 ? (
                            <span className="text-emerald-700 font-bold">FREE</span>
                          ) : (
                            formatINR(deliveryFee)
                          )}
                        </span>
                      </div>
                      <div className="flex justify-between font-extrabold text-sm text-rg-accent pt-1 border-t border-rg-border/70">
                        <span>Total Paid / Payable</span>
                        <span>{formatINR(totalPayable)}</span>
                      </div>
                    </div>
                  </div>

                  {ord.earnedCoupon && (
                    <div className="rounded-xl border border-dashed border-emerald-500 bg-emerald-50/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-bold text-emerald-900">
                        <Gift className="w-4 h-4 text-emerald-700" />
                        <span>
                          Reward Coupon Earned:{' '}
                          <span className="font-mono">{ord.earnedCoupon.code}</span>
                        </span>
                      </span>
                      <span className="text-emerald-800 font-semibold">
                        {ord.earnedCoupon.discount_type === 'percent'
                          ? `${ord.earnedCoupon.discount_value}% OFF`
                          : `${formatINR(ord.earnedCoupon.discount_value)} OFF`}{' '}
                        next order
                      </span>
                    </div>
                  )}

                  {/* Customer Order Actions */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Link
                      href={`/order-confirmation/${encodeURIComponent(ord.order_number)}`}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rg-border bg-white hover:bg-rg-tile text-xs font-bold text-rg-rosewood"
                    >
                      <Printer className="w-3.5 h-3.5 text-rg-accent" />
                      <span>View Invoice / Receipt</span>
                    </Link>
                    <a
                      href={waInvoiceHref}
                      target={isMobileDevice ? undefined : '_blank'}
                      rel={isMobileDevice ? undefined : 'noopener noreferrer'}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rg-wa hover:bg-rg-wa-hover text-white text-xs font-bold"
                    >
                      <WhatsAppIcon className="w-3.5 h-3.5" />
                      <span>Share Invoice on WhatsApp</span>
                    </a>
                    <Link
                      href={`/track-order?order=${encodeURIComponent(ord.order_number)}`}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rg-tile hover:bg-rg-border text-xs font-bold text-rg-accent"
                    >
                      <Truck className="w-3.5 h-3.5" />
                      <span>Live Status</span>
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      <TrustFooter settings={settings} />
    </div>
  );
}
