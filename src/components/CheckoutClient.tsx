'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  BadgePercent,
  CreditCard,
  Loader2,
  Lock,
  ShoppingBag,
  Tag,
} from 'lucide-react';
import { StoreHeader } from '@/components/StoreHeader';
import { TrustFooter } from '@/components/TrustFooter';
import { WhatsAppIcon } from '@/components/StoreLogo';
import { WhatsAppFallbackNote } from '@/components/WhatsAppFallbackNote';
import { useCart } from '@/context/CartContext';
import { useWhatsAppLink } from '@/hooks/useWhatsAppLink';
import { formatINR } from '@/lib/format';
import { calculateOrderTotals } from '@/lib/pricing';
import { createClient } from '@/lib/supabase/client';
import { buildCartWhatsAppMessage } from '@/lib/whatsapp';
import type { Coupon, PaymentMethod, StoreSettings } from '@/types/store';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
    };
  }
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') return resolve(false);
    if (window.Razorpay) return resolve(true);
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function CheckoutClient({ settings }: { settings: StoreSettings }) {
  const router = useRouter();
  const { items, isHydrated, clearCart } = useCart();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [pincode, setPincode] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [pincodeNotice, setPincodeNotice] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('prepaid');
  const [marketingConsent, setMarketingConsent] = useState(false); // Unticked by default per DPDP
  const [userId, setUserId] = useState<string | null>(null);

  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [couponFeedback, setCouponFeedback] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const supabase = createClient();
      supabase.auth.getUser().then(({ data }) => {
        if (data.user) {
          setUserId(data.user.id);
          if (data.user.email && !email) setEmail(data.user.email);
        }
      });
    } catch {
      // Guest checkout allowed
    }
  }, [email]);

  // Autofill city and state from 6-digit pincode
  useEffect(() => {
    if (!/^[0-9]{6}$/.test(pincode)) return;
    let active = true;
    fetch(`/api/pincode/${pincode}`)
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        if (data.city) setCity(data.city);
        if (data.state) setStateName(data.state);
        if (data.estimatedDeliveryDate) {
          setPincodeNotice(
            `Estimated delivery by ${data.estimatedDeliveryDate}${
              data.codAvailable ? ' · COD Available' : ' · Prepaid Only'
            }`
          );
        }
      })
      .catch(() => {
        // Ignore
      });
    return () => {
      active = false;
    };
  }, [pincode]);

  const totals = useMemo(
    () =>
      calculateOrderTotals({
        items,
        coupon: appliedCoupon,
        settings,
        paymentMethod,
      }),
    [items, appliedCoupon, settings, paymentMethod]
  );

  const buildWhatsAppSummary = useCallback(() => {
    const base = buildCartWhatsAppMessage(items);
    const addrLine = [name, phone, address, city, stateName, pincode]
      .filter(Boolean)
      .join(', ');
    return addrLine ? `${base}\n${addrLine}` : base;
  }, [items, name, phone, address, city, stateName, pincode]);

  const {
    href: whatsAppHref,
    webFallbackHref,
    isMobile,
  } = useWhatsAppLink(buildWhatsAppSummary);

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setCouponFeedback(null);
    const res = await fetch('/api/coupons/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: couponCode, subtotal: totals.subtotal }),
    });
    const data = await res.json();
    if (!res.ok) {
      setAppliedCoupon(null);
      setCouponFeedback(data.error || 'Invalid coupon.');
      return;
    }
    setAppliedCoupon(data.coupon as Coupon);
    setCouponFeedback(`Coupon ${data.coupon.code} applied!`);
  };

  const handlePrepaidRazorpayPay = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const orderRes = await fetch('/api/checkout/razorpay-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          phone,
          email,
          address,
          pincode,
          city,
          state: stateName,
          couponCode: appliedCoupon?.code || '',
          paymentMethod: 'prepaid',
          marketingConsent,
          userId,
          items: items.map((i) => ({
            productId: i.product.id,
            quantity: i.quantity,
          })),
        }),
      });

      const orderData = await orderRes.json();
      if (!orderRes.ok) {
        setError(orderData.error || 'Unable to start Razorpay checkout.');
        return;
      }

      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        setError('Could not load Razorpay Checkout script. Check your internet connection.');
        return;
      }

      const rzp = new window.Razorpay({
        key: orderData.keyId,
        amount: orderData.amountPaise,
        currency: orderData.currency,
        name: 'Chennai Gadgets',
        description: `Order ${orderData.orderNumber} (Prepaid ${settings.prepaid_discount_percent}% OFF)`,
        order_id: orderData.razorpayOrderId,
        prefill: {
          name,
          email: email || undefined,
          contact: phone,
        },
        theme: { color: '#0D5BC6' },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          const verifyRes = await fetch('/api/checkout/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              orderNumber: orderData.orderNumber,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            }),
          });
          const verifyData = await verifyRes.json();
          if (!verifyRes.ok) {
            setError(verifyData.error || 'Payment verification failed.');
            return;
          }
          clearCart();
          router.push(`/order-confirmation/${orderData.orderNumber}`);
        },
      });

      rzp.open();
    } catch {
      setError('Network error during checkout.');
    } finally {
      setSubmitting(false);
    }
  };

  // Fire-and-forget beacon AFTER native <a href> triggers WhatsApp (never blocks opening)
  const handleWhatsAppBeacon = () => {
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.sendBeacon === 'function' &&
      name.trim().length >= 2 &&
      /^[6-9][0-9]{9}$/.test(phone.replace(/\D/g, '').slice(-10)) &&
      /^[0-9]{6}$/.test(pincode)
    ) {
      const payload = JSON.stringify({
        name,
        phone,
        email,
        address,
        pincode,
        city,
        state: stateName,
        couponCode: appliedCoupon?.code || '',
        paymentMethod: 'whatsapp_cod',
        marketingConsent,
        userId,
        items: items.map((i) => ({
          productId: i.product.id,
          quantity: i.quantity,
        })),
      });
      navigator.sendBeacon(
        '/api/orders/cod',
        new Blob([payload], { type: 'application/json' })
      );
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <StoreHeader announcements={settings.announcements} />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0A2558] mb-6">
          Secure Checkout
        </h1>

        {!isHydrated ? (
          <div className="h-64 rounded-2xl bg-slate-100 animate-pulse" />
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-slate-100 bg-[#F7FAFF] p-10 text-center space-y-3">
            <ShoppingBag className="w-12 h-12 text-[#0D5BC6] mx-auto" />
            <p className="text-lg font-bold text-[#0A2558]">Your cart is empty</p>
            <Link
              href="/shop"
              className="inline-block px-6 py-2.5 rounded-xl bg-[#0D5BC6] text-white text-sm font-bold"
            >
              Browse Gadgets
            </Link>
          </div>
        ) : (
          <form
            onSubmit={handlePrepaidRazorpayPay}
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
          >
            {/* Left: Delivery Address & Payment Method */}
            <div className="lg:col-span-7 space-y-6">
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700"
                >
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <section className="rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
                <h2 className="text-lg font-extrabold text-[#0A2558]">
                  1. Delivery Details
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-[#0A2558] mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Karthik Kumar"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#0A2558] mb-1">
                      Mobile / WhatsApp Number *
                    </label>
                    <input
                      type="tel"
                      required
                      maxLength={10}
                      value={phone}
                      onChange={(e) =>
                        setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))
                      }
                      placeholder="9876543210"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0A2558] mb-1">
                    Email (optional, for payment receipt)
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0A2558] mb-1">
                    Full Delivery Address *
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Flat / House No, Street, Landmark"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-[#0A2558] mb-1">
                      Pincode *
                    </label>
                    <input
                      type="text"
                      required
                      inputMode="numeric"
                      maxLength={6}
                      value={pincode}
                      onChange={(e) =>
                        setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))
                      }
                      placeholder="600078"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#0A2558] mb-1">
                      City *
                    </label>
                    <input
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Chennai"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#0A2558] mb-1">
                      State *
                    </label>
                    <input
                      type="text"
                      required
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      placeholder="Tamil Nadu"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>
                </div>

                {pincodeNotice && (
                  <p className="text-xs font-semibold text-emerald-700">
                    ✓ {pincodeNotice}
                  </p>
                )}

                {/* DPDP Explicit Unticked Consent Checkbox */}
                <label className="flex items-start gap-2.5 pt-2 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={marketingConsent}
                    onChange={(e) => setMarketingConsent(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300"
                  />
                  <span>
                    Send me offers and updates on WhatsApp (optional — you can opt out anytime).
                  </span>
                </label>
              </section>

              <section className="rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-3.5">
                <h2 className="text-lg font-extrabold text-[#0A2558]">
                  2. Payment Method
                </h2>

                <label
                  className={`flex items-start gap-3 rounded-2xl border-2 p-4 cursor-pointer transition-colors ${
                    paymentMethod === 'prepaid'
                      ? 'border-[#0D5BC6] bg-[#EEF4FF]/60'
                      : 'border-slate-200'
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === 'prepaid'}
                    onChange={() => setPaymentMethod('prepaid')}
                    className="mt-1"
                  />
                  <div className="flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-extrabold text-[#0A2558]">
                        Prepaid (UPI, Cards, Netbanking, Wallets)
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                        {settings.prepaid_discount_percent}% OFF
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Powered by Razorpay. Extra {settings.prepaid_discount_percent}% discount applied automatically!
                    </p>
                  </div>
                </label>

                <label
                  className={`flex items-start gap-3 rounded-2xl border-2 p-4 cursor-pointer transition-colors ${
                    paymentMethod === 'whatsapp_cod'
                      ? 'border-[#25D366] bg-emerald-50/40'
                      : 'border-slate-200'
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === 'whatsapp_cod'}
                    onChange={() => setPaymentMethod('whatsapp_cod')}
                    className="mt-1"
                  />
                  <div>
                    <span className="text-sm font-extrabold text-[#0A2558]">
                      Order on WhatsApp / COD
                    </span>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Send your order directly on WhatsApp (no prepaid discount).
                    </p>
                  </div>
                </label>
              </section>
            </div>

            {/* Right: Order Summary */}
            <aside className="lg:col-span-5 rounded-2xl border border-slate-200 bg-[#F7FAFF] p-5 sm:p-6 space-y-4 sticky top-28">
              <h2 className="text-lg font-extrabold text-[#0A2558]">Order Summary</h2>

              <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                {items.map(({ product, quantity }) => (
                  <div key={product.id} className="flex items-center gap-3">
                    <div className="relative w-12 h-12 rounded-lg bg-white border border-slate-100 shrink-0 p-1">
                      <Image
                        src={product.image_url}
                        alt={product.name}
                        fill
                        sizes="48px"
                        className="object-contain"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-[#0A2558] truncate">
                        {product.name}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Qty: {quantity} × {formatINR(product.price)}
                      </p>
                    </div>
                    <span className="text-xs font-bold text-[#0A2558]">
                      {formatINR(product.price * quantity)}
                    </span>
                  </div>
                ))}
              </div>

              {/* Coupon */}
              <div className="flex gap-2 pt-2 border-t border-slate-200">
                <div className="relative flex-1">
                  <Tag className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                    placeholder="Coupon code"
                    className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs uppercase"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleApplyCoupon}
                  className="px-4 py-2 rounded-xl bg-[#0A2558] text-white text-xs font-bold"
                >
                  Apply
                </button>
              </div>
              {couponFeedback && (
                <p className="text-xs font-medium text-emerald-700">{couponFeedback}</p>
              )}

              <div className="space-y-2 text-sm border-t border-b border-slate-200 py-3">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span>{formatINR(totals.subtotal)}</span>
                </div>
                {totals.couponDiscount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>Coupon Discount</span>
                    <span>-{formatINR(totals.couponDiscount)}</span>
                  </div>
                )}
                {totals.prepaidDiscount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-bold">
                    <span>Prepaid Discount ({settings.prepaid_discount_percent}%)</span>
                    <span>-{formatINR(totals.prepaidDiscount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-600">
                  <span>Shipping</span>
                  <span>
                    {totals.shippingCharge === 0
                      ? 'FREE'
                      : formatINR(totals.shippingCharge)}
                  </span>
                </div>
              </div>

              {paymentMethod === 'prepaid' && totals.prepaidDiscount > 0 && (
                <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2.5 text-xs font-extrabold text-emerald-800">
                  <BadgePercent className="w-4 h-4 shrink-0" />
                  <span>
                    You saved {formatINR(totals.prepaidDiscount)} with prepaid!
                  </span>
                </div>
              )}

              <div className="flex justify-between items-center">
                <span className="text-base font-bold text-[#0A2558]">Total Payable</span>
                <span className="text-2xl font-extrabold text-[#0D5BC6]">
                  {formatINR(totals.total)}
                </span>
              </div>

              {paymentMethod === 'prepaid' ? (
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-5 rounded-xl bg-[#0D5BC6] hover:bg-[#0A4AA3] disabled:opacity-60 text-white font-bold text-base shadow-sm"
                >
                  {submitting ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <CreditCard className="w-5 h-5" />
                  )}
                  <span>
                    {submitting
                      ? 'Starting Razorpay...'
                      : `Pay ${formatINR(totals.total)} Now`}
                  </span>
                </button>
              ) : (
                <div className="space-y-2">
                  <a
                    href={whatsAppHref}
                    target={isMobile ? undefined : '_blank'}
                    rel={isMobile ? undefined : 'noopener noreferrer'}
                    onClick={handleWhatsAppBeacon}
                    className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-5 rounded-xl bg-[#25D366] hover:bg-[#1EBE5D] text-white font-bold text-base shadow-sm"
                  >
                    <WhatsAppIcon className="w-5 h-5" />
                    <span>Order on WhatsApp ({formatINR(totals.total)})</span>
                  </a>
                  <WhatsAppFallbackNote webFallbackHref={webFallbackHref} />
                </div>
              )}

              <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
                <Lock className="w-3.5 h-3.5 text-emerald-600" />
                <span>256-bit SSL encrypted checkout</span>
              </p>
            </aside>
          </form>
        )}
      </main>

      <TrustFooter settings={settings} />
    </div>
  );
}
