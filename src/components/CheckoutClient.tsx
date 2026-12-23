'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  BadgePercent,
  CheckCircle2,
  CreditCard,
  Loader2,
  Lock,
  Minus,
  Plus,
  RefreshCw,
  ShoppingBag,
  Tag,
  Trash2,
  Truck,
} from 'lucide-react';
import {
  ShippingCostDisplay,
  ShippingProgressBar,
} from '@/components/ShippingProgressBar';
import { StoreHeader } from '@/components/StoreHeader';
import { TrustFooter } from '@/components/TrustFooter';
import { useCart } from '@/context/CartContext';
import { formatINR } from '@/lib/format';
import { saveMyOrderReceipt } from '@/lib/orders/my-orders-storage';
import { calculateDualPricing, calculateOrderTotals } from '@/lib/pricing';
import { createClient } from '@/lib/supabase/client';
import type { CartItem, Product } from '@/types/product';
import type { Coupon, PaymentMethod, StoreSettings } from '@/types/store';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on?: (event: string, cb: () => void) => void;
    };
  }
}

const CHECKOUT_PROFILE_KEY = 'cg_checkout_profile_v1';

interface CheckoutClientProps {
  settings: StoreSettings;
  isBuyNowMode?: boolean;
  buyNowProduct?: Product | null;
  buyNowError?: string | null;
  initialBuyNowQty?: number;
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

export function CheckoutClient({
  settings: initialSettings,
  isBuyNowMode = false,
  buyNowProduct = null,
  buyNowError = null,
  initialBuyNowQty = 1,
}: CheckoutClientProps) {
  const router = useRouter();
  const {
    items: cartItems,
    isHydrated,
    addItem,
    updateQuantity,
    removeItem,
    clearCart,
  } = useCart();
  const [settings, setSettings] = useState<StoreSettings>(initialSettings);

  const [buyNowQty, setBuyNowQty] = useState<number>(initialBuyNowQty);

  const otherCartItems = useMemo(() => {
    if (!isBuyNowMode || !buyNowProduct) return [];
    return cartItems.filter((item) => item.product.id !== buyNowProduct.id);
  }, [isBuyNowMode, buyNowProduct, cartItems]);

  const mergeBuyNowIntoCart = () => {
    if (!buyNowProduct) return;
    const existing = cartItems.find((item) => item.product.id === buyNowProduct.id);
    if (existing) {
      updateQuantity(buyNowProduct.id, Math.max(existing.quantity, buyNowQty));
    } else {
      addItem(buyNowProduct, buyNowQty);
    }
  };

  const activeItems: CartItem[] = useMemo(() => {
    if (isBuyNowMode) {
      return buyNowProduct ? [{ product: buyNowProduct, quantity: buyNowQty }] : [];
    }
    return cartItems;
  }, [isBuyNowMode, buyNowProduct, buyNowQty, cartItems]);

  // Delivery fields
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [pincode, setPincode] = useState('');
  const [houseStreet, setHouseStreet] = useState('');
  const [areaLandmark, setAreaLandmark] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [marketingConsent, setMarketingConsent] = useState(false); // Unticked by default (DPDP)
  const [userId, setUserId] = useState<string | null>(null);

  const [pincodeStatus, setPincodeStatus] = useState<{
    serviceable: boolean;
    codAvailable: boolean;
    estimatedDeliveryDate?: string;
  } | null>(null);

  const onlineEnabled = Boolean(settings.online_payment_enabled);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    onlineEnabled ? 'online' : 'cod'
  );
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [couponFeedback, setCouponFeedback] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [failedOrderAttempt, setFailedOrderAttempt] = useState<{
    orderNumber: string;
    reason: string;
  } | null>(null);

  // Load saved profile from device storage + Supabase user email if signed in
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(CHECKOUT_PROFILE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Record<string, string>;
        if (parsed.name) setName((prev) => prev || parsed.name);
        if (parsed.phone) setPhone((prev) => prev || parsed.phone);
        if (parsed.email) setEmail((prev) => prev || parsed.email);
        if (parsed.pincode) setPincode((prev) => prev || parsed.pincode);
        if (parsed.houseStreet) setHouseStreet((prev) => prev || parsed.houseStreet);
        if (parsed.areaLandmark) setAreaLandmark((prev) => prev || parsed.areaLandmark);
        if (parsed.city) setCity((prev) => prev || parsed.city);
        if (parsed.stateName) setStateName((prev) => prev || parsed.stateName);
      }
    } catch {
      // Ignore malformed profile
    }

    try {
      const supabase = createClient();
      supabase.auth.getUser().then(({ data }) => {
        if (data.user) {
          setUserId(data.user.id);
          if (data.user.email) {
            setEmail((prev) => prev || data.user!.email || '');
          }
        }
      });
    } catch {
      // Guest checkout supported
    }

    // Also prefill phone/name from verified Mobile OTP customer cookie if present
    fetch('/api/auth/mobile-otp/session', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.customer?.phone) {
          setPhone((prev) => prev || data.customer.phone);
        }
        if (data?.customer?.name) {
          setName((prev) => prev || data.customer.name);
        }
      })
      .catch(() => {});
  }, []);

  // Pincode autofill & COD eligibility check
  useEffect(() => {
    if (!/^[0-9]{6}$/.test(pincode)) {
      setPincodeStatus(null);
      return;
    }
    let active = true;
    fetch(`/api/pincode/${pincode}`)
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        if (data.city) setCity(data.city);
        if (data.state) setStateName(data.state);
        setPincodeStatus({
          serviceable: data.serviceable !== false,
          codAvailable: Boolean(data.codAvailable),
          estimatedDeliveryDate: data.estimatedDeliveryDate,
        });
      })
      .catch(() => {
        // Non-fatal fallback
      });
    return () => {
      active = false;
    };
  }, [pincode]);

  const onlineTotals = useMemo(
    () =>
      calculateOrderTotals({
        items: activeItems,
        coupon: appliedCoupon,
        settings,
        paymentMethod: 'online',
      }),
    [activeItems, appliedCoupon, settings]
  );

  const codTotals = useMemo(
    () =>
      calculateOrderTotals({
        items: activeItems,
        coupon: appliedCoupon,
        settings,
        paymentMethod: 'cod',
      }),
    [activeItems, appliedCoupon, settings]
  );

  const totals = paymentMethod === 'online' ? onlineTotals : codTotals;

  const codDisabledReason = useMemo(() => {
    if (!settings.cod_enabled) {
      return 'Cash on Delivery is currently turned off. Please pay online.';
    }
    if (pincodeStatus && !pincodeStatus.codAvailable) {
      return `Cash on Delivery is unavailable for pincode ${pincode}. Please pay online.`;
    }
    if (
      settings.cod_max_order_value !== null &&
      settings.cod_max_order_value > 0 &&
      codTotals.total > settings.cod_max_order_value
    ) {
      return `COD is available for orders up to ${formatINR(settings.cod_max_order_value)}.`;
    }
    return null;
  }, [settings, pincodeStatus, pincode, codTotals.total]);

  useEffect(() => {
    if (!onlineEnabled && paymentMethod === 'online') {
      setPaymentMethod('cod');
    } else if (onlineEnabled && paymentMethod === 'cod' && codDisabledReason) {
      setPaymentMethod('online');
    }
  }, [onlineEnabled, paymentMethod, codDisabledReason]);

  const saveDeviceProfile = () => {
    try {
      window.localStorage.setItem(
        CHECKOUT_PROFILE_KEY,
        JSON.stringify({
          name,
          phone,
          email,
          pincode,
          houseStreet,
          areaLandmark,
          city,
          stateName,
        })
      );
    } catch {
      // Ignore storage error
    }
  };

  const validateFormClient = (): boolean => {
    const errs: Record<string, string> = {};
    if (name.trim().length < 2) errs.name = 'Enter your full name.';
    const cleanPhone = phone.replace(/\D/g, '').slice(-10);
    if (!/^[6-9][0-9]{9}$/.test(cleanPhone)) {
      errs.phone = 'Enter a valid 10-digit Indian mobile number.';
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errs.email = 'Enter a valid email address or leave empty.';
    }
    if (!/^[0-9]{6}$/.test(pincode)) {
      errs.pincode = 'Enter a valid 6-digit pincode.';
    }
    if (houseStreet.trim().length < 5) {
      errs.houseStreet = 'Enter House/Flat No., Building and Street address.';
    }
    if (city.trim().length < 2) errs.city = 'City is required.';
    if (stateName.trim().length < 2) errs.state = 'State is required.';

    setFieldErrors(errs);
    const first = Object.values(errs)[0];
    if (first) {
      setError(first);
      return false;
    }
    return true;
  };

  const buildOrderPayload = (method: PaymentMethod, expected: number) => ({
    name: name.trim(),
    phone: phone.replace(/\D/g, '').slice(-10),
    email: email.trim(),
    pincode: pincode.trim(),
    houseStreet: houseStreet.trim(),
    areaLandmark: areaLandmark.trim(),
    address: [houseStreet.trim(), areaLandmark.trim()].filter(Boolean).join(', '),
    city: city.trim(),
    state: stateName.trim(),
    couponCode: appliedCoupon?.code || '',
    paymentMethod: method,
    marketingConsent,
    consentMessages: marketingConsent,
    userId,
    expectedTotal: expected,
    items: activeItems.map((i) => ({
      productId: i.product.id,
      quantity: i.quantity,
    })),
  });

  const refreshLiveSettings = async () => {
    try {
      const res = await fetch('/api/store-settings', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data?.settings) setSettings(data.settings as StoreSettings);
      }
    } catch {
      // Ignore
    }
  };

  const startOnlinePayment = async () => {
    setError(null);
    setFailedOrderAttempt(null);
    if (!validateFormClient()) return;

    setSubmitting(true);
    try {
      const orderRes = await fetch('/api/checkout/razorpay-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildOrderPayload('online', onlineTotals.total)),
      });

      const orderData = await orderRes.json();
      if (!orderRes.ok) {
        if (orderRes.status === 409 && orderData.code === 'PRICE_CHANGED') {
          await refreshLiveSettings();
          router.refresh();
        }
        if (orderData.fieldErrors) setFieldErrors(orderData.fieldErrors);
        setError(orderData.error || 'Unable to start online payment.');
        setSubmitting(false);
        return;
      }

      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        setError('Could not load Razorpay Checkout. Check your internet connection.');
        setSubmitting(false);
        return;
      }

      let finalized = false;

      const rzp = new window.Razorpay({
        key: orderData.keyId,
        amount: orderData.amountPaise,
        currency: orderData.currency,
        name: 'Chennai Gadgets',
        description: `Chennai Gadgets Online Checkout (${settings.prepaid_discount_percent}% Prepaid OFF)`,
        order_id: orderData.razorpayOrderId,
        prefill: {
          name: name.trim(),
          email: email.trim() || undefined,
          contact: phone.replace(/\D/g, '').slice(-10),
        },
        theme: { color: '#8C4650' },
        modal: {
          ondismiss: () => {
            if (finalized) return;
            fetch('/api/checkout/fail', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                razorpayOrderId: orderData.razorpayOrderId,
                reason: 'Customer closed Razorpay payment modal',
              }),
            }).catch(() => {});
            setSubmitting(false);
            setFailedOrderAttempt(null);
            setError(
              'Payment cancelled. No order was placed — you can try Pay Online again or select Cash on Delivery.'
            );
          },
        },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          finalized = true;
          try {
            const verifyRes = await fetch('/api/checkout/verify', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                checkoutToken: orderData.checkoutToken,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });
            const verifyData = await verifyRes.json();
            if (!verifyRes.ok) {
              setSubmitting(false);
              setFailedOrderAttempt(null);
              setError(
                verifyData.error ||
                  'Payment verification could not be completed. No order was placed — retry Pay Online or choose Cash on Delivery.'
              );
              return;
            }
            saveDeviceProfile();
            if (verifyData.orderNumber && verifyData.receiptToken) {
              saveMyOrderReceipt({
                orderNumber: verifyData.orderNumber,
                receiptToken: verifyData.receiptToken,
                phone,
              });
            }
            if (!isBuyNowMode) clearCart();
            router.push(`/order/${encodeURIComponent(verifyData.orderNumber)}`);
          } catch {
            setSubmitting(false);
            setError(
              'Network error verifying payment. If money was debited, contact support with your payment reference.'
            );
          }
        },
      });

      if (typeof rzp.on === 'function') {
        rzp.on('payment.failed', () => {
          if (finalized) return;
          finalized = true;
          fetch('/api/checkout/fail', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              razorpayOrderId: orderData.razorpayOrderId,
              reason: 'Razorpay payment failed',
            }),
          }).catch(() => {});
          setSubmitting(false);
          setFailedOrderAttempt(null);
          setError(
            'Your payment could not be completed and no order was placed. Retry Pay Online or switch to Cash on Delivery.'
          );
        });
      }

      rzp.open();
    } catch {
      setError('Network error during checkout.');
      setSubmitting(false);
    }
  };

  const placeCodOrder = async () => {
    setError(null);
    setFailedOrderAttempt(null);
    if (!validateFormClient()) return;

    if (codDisabledReason) {
      setError(codDisabledReason);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/orders/cod', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildOrderPayload('cod', codTotals.total)),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 409 && data.code === 'PRICE_CHANGED') {
          await refreshLiveSettings();
          router.refresh();
        }
        if (data.fieldErrors) setFieldErrors(data.fieldErrors);
        setError(data.error || 'Could not place Cash on Delivery order.');
        setSubmitting(false);
        return;
      }

      saveDeviceProfile();
      if (data.orderNumber && data.receiptToken) {
        saveMyOrderReceipt({
          orderNumber: data.orderNumber,
          receiptToken: data.receiptToken,
          phone,
        });
      }
      if (!isBuyNowMode) clearCart();
      router.push(`/order/${encodeURIComponent(data.orderNumber)}`);
    } catch {
      setError('Network error placing order. Please try again.');
      setSubmitting(false);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (paymentMethod === 'online') {
      await startOnlinePayment();
    } else {
      await placeCodOrder();
    }
  };

  const handleApplyCoupon = async () => {
    setCouponFeedback(null);
    const cleanPhone = phone.replace(/\D/g, '').slice(-10);
    const preCoupon = calculateOrderTotals({
      items: activeItems,
      coupon: null,
      settings,
      paymentMethod,
    });
    const res = await fetch('/api/coupons/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: couponCode,
        phone: cleanPhone,
        requirePhoneMatch: Boolean(cleanPhone),
        subtotal: preCoupon.productSubtotalAfterDiscounts,
        isOnline: paymentMethod === 'online',
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setAppliedCoupon(null);
      setCouponFeedback(data.error || 'Invalid coupon.');
      return;
    }
    setAppliedCoupon(data.coupon as Coupon);
    setCouponFeedback(
      data.notice
        ? `Coupon ${data.coupon.code} applied! (${data.notice})`
        : `Coupon ${data.coupon.code} applied!`
    );
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponCode('');
    setCouponFeedback(null);
  };

  const readyToRender = isBuyNowMode || isHydrated;

  return (
    <div className="min-h-screen flex flex-col bg-rg-blush text-rg-rosewood">
      <StoreHeader announcements={settings.announcements} />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-rg-rosewood">
            {isBuyNowMode ? 'Express Checkout (Buy Now)' : 'Secure Checkout'}
          </h1>
          {isBuyNowMode && buyNowProduct && (
            <button
              type="button"
              onClick={() => {
                mergeBuyNowIntoCart();
                router.push('/shop');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-rg-tile hover:bg-white border border-rg-border text-xs font-bold text-rg-accent transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add More Products to Order</span>
            </button>
          )}
        </div>

        {!readyToRender ? (
          <div className="h-64 rounded-2xl bg-rg-tile animate-pulse" />
        ) : buyNowError || activeItems.length === 0 ? (
          <div className="rounded-2xl border border-rg-border bg-white p-10 text-center space-y-3">
            <ShoppingBag className="w-12 h-12 text-rg-accent mx-auto" />
            <p className="text-lg font-bold text-rg-rosewood">
              {buyNowError || 'Your cart is empty'}
            </p>
            <Link
              href="/shop"
              className="inline-block px-6 py-2.5 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white text-sm font-bold"
            >
              Browse Gadgets
            </Link>
          </div>
        ) : (
          <form
            onSubmit={handleFormSubmit}
            noValidate
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
          >
            {/* Left: Delivery Address & Payment Selection */}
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

              {failedOrderAttempt && (
                <div
                  role="alert"
                  className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 space-y-3"
                >
                  <div className="flex items-start gap-2 text-amber-900">
                    <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-amber-700" />
                    <div>
                      <p className="text-sm font-extrabold">
                        Online payment incomplete ({failedOrderAttempt.orderNumber})
                      </p>
                      <p className="text-xs mt-0.5">{failedOrderAttempt.reason}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => {
                        setPaymentMethod('online');
                        void startOnlinePayment();
                      }}
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white text-xs font-bold"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Retry Online Payment ({formatINR(onlineTotals.total)})</span>
                    </button>
                    {!codDisabledReason && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => {
                          setPaymentMethod('cod');
                          void placeCodOrder();
                        }}
                        className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rg-border bg-white hover:bg-rg-tile text-rg-rosewood text-xs font-bold"
                      >
                        <Truck className="w-3.5 h-3.5" />
                        <span>
                          Switch to Cash on Delivery ({formatINR(codTotals.total)})
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* 1. Delivery Details */}
              <section className="rounded-2xl border border-rg-border bg-white p-5 sm:p-6 space-y-4 shadow-xs">
                <h2 className="font-heading text-lg font-bold text-rg-rosewood">
                  1. Delivery Address
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-rg-rosewood mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        setFieldErrors((f) => ({ ...f, name: '' }));
                      }}
                      placeholder="Karthik Kumar"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-rg-border bg-white text-sm text-rg-rosewood"
                    />
                    {fieldErrors.name && (
                      <p className="text-[11px] text-red-600 mt-1">{fieldErrors.name}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-rg-rosewood mb-1">
                      10-Digit Mobile Number *
                    </label>
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value.replace(/\D/g, '').slice(0, 10));
                        setFieldErrors((f) => ({ ...f, phone: '' }));
                      }}
                      placeholder="9876543210"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-rg-border bg-white text-sm text-rg-rosewood"
                    />
                    {fieldErrors.phone && (
                      <p className="text-[11px] text-red-600 mt-1">{fieldErrors.phone}</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-rg-rosewood mb-1">
                      Email (optional, for order confirmation)
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        setFieldErrors((f) => ({ ...f, email: '' }));
                      }}
                      placeholder="you@example.com"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-rg-border bg-white text-sm text-rg-rosewood"
                    />
                    {fieldErrors.email && (
                      <p className="text-[11px] text-red-600 mt-1">{fieldErrors.email}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-rg-rosewood mb-1">
                      Pincode *
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={pincode}
                      onChange={(e) => {
                        setPincode(e.target.value.replace(/\D/g, '').slice(0, 6));
                        setFieldErrors((f) => ({ ...f, pincode: '' }));
                      }}
                      placeholder="600078"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-rg-border bg-white text-sm text-rg-rosewood"
                    />
                    {fieldErrors.pincode && (
                      <p className="text-[11px] text-red-600 mt-1">{fieldErrors.pincode}</p>
                    )}
                  </div>
                </div>

                {pincodeStatus && (
                  <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-800">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      {pincodeStatus.estimatedDeliveryDate
                        ? `Estimated delivery by ${pincodeStatus.estimatedDeliveryDate}`
                        : 'Serviceable pincode'}{' '}
                      · {pincodeStatus.codAvailable ? 'COD Available' : 'Prepaid Only'}
                    </span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-rg-rosewood mb-1">
                    House / Flat No., Building &amp; Street *
                  </label>
                  <input
                    type="text"
                    value={houseStreet}
                    onChange={(e) => {
                      setHouseStreet(e.target.value);
                      setFieldErrors((f) => ({ ...f, houseStreet: '' }));
                    }}
                    placeholder="No. 14, 2nd Cross Street"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-rg-border bg-white text-sm text-rg-rosewood"
                  />
                  {fieldErrors.houseStreet && (
                    <p className="text-[11px] text-red-600 mt-1">{fieldErrors.houseStreet}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-rg-rosewood mb-1">
                    Area / Colony / Landmark (optional)
                  </label>
                  <input
                    type="text"
                    value={areaLandmark}
                    onChange={(e) => setAreaLandmark(e.target.value)}
                    placeholder="Near Bus Stand, Nesapakkam"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-rg-border bg-white text-sm text-rg-rosewood"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-rg-rosewood mb-1">
                      City *
                    </label>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => {
                        setCity(e.target.value);
                        setFieldErrors((f) => ({ ...f, city: '' }));
                      }}
                      placeholder="Chennai"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-rg-border bg-white text-sm text-rg-rosewood"
                    />
                    {fieldErrors.city && (
                      <p className="text-[11px] text-red-600 mt-1">{fieldErrors.city}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-rg-rosewood mb-1">
                      State *
                    </label>
                    <input
                      type="text"
                      value={stateName}
                      onChange={(e) => {
                        setStateName(e.target.value);
                        setFieldErrors((f) => ({ ...f, state: '' }));
                      }}
                      placeholder="Tamil Nadu"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-rg-border bg-white text-sm text-rg-rosewood"
                    />
                    {fieldErrors.state && (
                      <p className="text-[11px] text-red-600 mt-1">{fieldErrors.state}</p>
                    )}
                  </div>
                </div>

                <label className="flex items-start gap-2.5 pt-1 text-xs text-rg-muted-on-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={marketingConsent}
                    onChange={(e) => setMarketingConsent(e.target.checked)}
                    className="mt-0.5 rounded border-rg-border accent-rg-accent"
                  />
                  <span>
                    <strong className="text-rg-rosewood">
                      Send my order updates and coupon on WhatsApp and SMS
                    </strong>
                    <span className="block text-[11px] text-rg-muted mt-0.5">
                      Optional. You can reply STOP at any time to opt out.
                    </span>
                  </span>
                </label>
              </section>

              {/* 2. Payment Method Radio Cards */}
              <section className="rounded-2xl border border-rg-border bg-white p-5 sm:p-6 space-y-3.5 shadow-xs">
                <h2 className="font-heading text-lg font-bold text-rg-rosewood">
                  2. Payment Method
                </h2>

                {/* Online Option (Shown only when Online payment is enabled in Admin Settings) */}
                {onlineEnabled && (
                  <label
                    className={`flex items-start gap-3 rounded-2xl border-2 p-4 cursor-pointer transition-colors ${
                      paymentMethod === 'online'
                        ? 'border-emerald-600 bg-emerald-50/50'
                        : 'border-rg-border hover:border-rg-accent/60'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === 'online'}
                      onChange={() => setPaymentMethod('online')}
                      className="mt-1 accent-emerald-600"
                    />
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-extrabold text-rg-rosewood">
                            Pay Online (UPI, Cards, Netbanking, Wallets)
                          </span>
                          {settings.prepaid_discount_percent > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-extrabold">
                              {settings.prepaid_discount_percent}% OFF
                            </span>
                          )}
                        </div>
                        <span className="text-base font-extrabold text-emerald-700">
                          {formatINR(onlineTotals.total)}
                        </span>
                      </div>

                      {onlineTotals.prepaidDiscount > 0 && (
                        <p className="text-xs font-bold text-emerald-700">
                          You save {formatINR(onlineTotals.prepaidDiscount)} with online payment!
                        </p>
                      )}

                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {['UPI', 'VISA', 'Mastercard', 'RuPay', 'Razorpay'].map((badge) => (
                          <span
                            key={badge}
                            className="px-2 py-0.5 rounded bg-white border border-rg-border text-[10px] font-bold text-rg-rosewood"
                          >
                            {badge}
                          </span>
                        ))}
                      </div>
                    </div>
                  </label>
                )}

                {/* Cash on Delivery Option */}
                <label
                  className={`flex items-start gap-3 rounded-2xl border-2 p-4 transition-colors ${
                    codDisabledReason
                      ? 'border-rg-border bg-gray-50 opacity-65 cursor-not-allowed'
                      : paymentMethod === 'cod'
                        ? 'border-rg-accent bg-rg-tile/60 cursor-pointer'
                        : 'border-rg-border hover:border-rg-accent/60 cursor-pointer'
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    disabled={Boolean(codDisabledReason)}
                    checked={paymentMethod === 'cod'}
                    onChange={() => setPaymentMethod('cod')}
                    className="mt-1 accent-rg-accent"
                  />
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-sm font-extrabold text-rg-rosewood">
                        Cash on Delivery
                      </span>
                      <span className="text-base font-extrabold text-rg-rosewood">
                        {formatINR(codTotals.total)}
                      </span>
                    </div>
                    <p className="text-xs text-rg-muted-on-white">
                      {codDisabledReason
                        ? codDisabledReason
                        : onlineEnabled && onlineTotals.prepaidDiscount > 0
                          ? `Pay in cash when your order arrives. Save ${settings.prepaid_discount_percent}% (${formatINR(
                              onlineTotals.prepaidDiscount
                            )}) by paying online.`
                          : 'Pay in cash when your order is delivered to your address.'}
                    </p>
                  </div>
                </label>
              </section>
            </div>

            {/* Right: Sticky Order Summary + Quantity Controls */}
            <aside className="lg:col-span-5 rounded-2xl border border-rg-border bg-white p-5 sm:p-6 space-y-4 lg:sticky lg:top-28 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-heading text-lg font-bold text-rg-rosewood">
                  Order Summary ({activeItems.reduce((sum, i) => sum + i.quantity, 0)})
                </h2>
                {isBuyNowMode ? (
                  <button
                    type="button"
                    onClick={() => {
                      mergeBuyNowIntoCart();
                      router.push('/shop');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rg-tile hover:bg-rg-blush border border-rg-border text-xs font-bold text-rg-accent transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add More</span>
                  </button>
                ) : (
                  <Link
                    href="/shop"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rg-tile hover:bg-rg-blush border border-rg-border text-xs font-bold text-rg-accent transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add More</span>
                  </Link>
                )}
              </div>

              {isBuyNowMode && otherCartItems.length > 0 && (
                <div className="rounded-xl border border-rg-accent/30 bg-rg-tile/70 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <p className="text-xs text-rg-rosewood leading-snug">
                    You have{' '}
                    <span className="font-bold">
                      {otherCartItems.reduce((s, i) => s + i.quantity, 0)} more{' '}
                      {otherCartItems.reduce((s, i) => s + i.quantity, 0) === 1
                        ? 'item'
                        : 'items'}
                    </span>{' '}
                    in your cart. Buy all together?
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      mergeBuyNowIntoCart();
                      router.replace('/checkout');
                    }}
                    className="shrink-0 px-3 py-1.5 rounded-lg bg-rg-primary hover:bg-rg-primary-hover text-white text-xs font-bold whitespace-nowrap"
                  >
                    Combine &amp; Buy All
                  </button>
                </div>
              )}

              <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
                {activeItems.map(({ product, quantity }) => {
                  const dual = calculateDualPricing(
                    product.price,
                    settings,
                    product.category
                  );
                  const maxQty =
                    typeof product.stock_count === 'number' && product.stock_count > 0
                      ? Math.min(20, product.stock_count)
                      : 20;
                  const activeUnitPrice =
                    paymentMethod === 'online' ? dual.prepaidPrice : dual.codPrice;

                  return (
                    <div
                      key={product.id}
                      className="flex items-start gap-3 pb-2.5 border-b border-rg-border/50 last:border-b-0"
                    >
                      <div className="relative w-14 h-14 rounded-lg bg-white border border-rg-border/60 shrink-0 p-1">
                        <Image
                          src={product.image_url}
                          alt={product.name}
                          fill
                          sizes="56px"
                          className="object-contain"
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-xs font-bold text-rg-rosewood line-clamp-2">
                          {product.name}
                        </p>
                        <div className="flex items-center justify-between gap-2">
                          <div className="inline-flex items-center rounded-lg border border-rg-border bg-rg-blush">
                            <button
                              type="button"
                              aria-label={`Decrease quantity for ${product.name}`}
                              onClick={() => {
                                if (isBuyNowMode) {
                                  setBuyNowQty((q) => Math.max(1, q - 1));
                                } else {
                                  updateQuantity(product.id, Math.max(1, quantity - 1));
                                }
                              }}
                              className="p-1.5 text-rg-rosewood hover:bg-rg-tile rounded-l-lg"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="px-2.5 text-xs font-extrabold text-rg-rosewood">
                              {quantity}
                            </span>
                            <button
                              type="button"
                              aria-label={`Increase quantity for ${product.name}`}
                              onClick={() => {
                                if (isBuyNowMode) {
                                  setBuyNowQty((q) => Math.min(maxQty, q + 1));
                                } else {
                                  updateQuantity(
                                    product.id,
                                    Math.min(maxQty, quantity + 1)
                                  );
                                }
                              }}
                              className="p-1.5 text-rg-rosewood hover:bg-rg-tile rounded-r-lg"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="flex items-center gap-2">
                            <div className="text-right">
                              <span className="text-xs font-extrabold text-rg-rosewood block">
                                {formatINR(activeUnitPrice * quantity)}
                              </span>
                              {paymentMethod === 'online' && dual.isEligible && (
                                <span className="text-[10px] text-rg-muted line-through">
                                  {formatINR(dual.codPrice * quantity)}
                                </span>
                              )}
                            </div>
                            {!isBuyNowMode && (
                              <button
                                type="button"
                                onClick={() => removeItem(product.id)}
                                aria-label={`Remove ${product.name}`}
                                className="p-1.5 rounded-lg text-rg-muted-on-white hover:text-red-600 hover:bg-red-50 transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Shipping Progress Bar */}
              <ShippingProgressBar
                productSubtotalAfterDiscounts={totals.productSubtotalAfterDiscounts}
                freeShippingLimit={totals.freeShippingLimit}
                shippingCharge={totals.shippingCharge}
                amountForFreeShipping={totals.amountForFreeShipping}
              />

              {/* Have a coupon? */}
              <div className="space-y-1.5 pt-2 border-t border-rg-border">
                <label className="block text-xs font-bold text-rg-rosewood">
                  Have a coupon?
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Tag className="w-3.5 h-3.5 text-rg-muted-on-white absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={couponCode}
                      onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                      placeholder="Enter coupon code"
                      className="w-full pl-8 pr-3 py-2 rounded-xl border border-rg-border bg-rg-blush/50 text-xs text-rg-rosewood uppercase"
                    />
                  </div>
                  {appliedCoupon ? (
                    <button
                      type="button"
                      onClick={handleRemoveCoupon}
                      className="px-3.5 py-2 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-bold hover:underline"
                    >
                      Remove
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleApplyCoupon}
                      className="px-4 py-2 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white text-xs font-bold"
                    >
                      Apply
                    </button>
                  )}
                </div>
              </div>
              {couponFeedback && (
                <p
                  className={`text-xs font-medium ${
                    appliedCoupon ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {couponFeedback}
                </p>
              )}

              {/* Dual Totals Comparison */}
              <div className="space-y-2 text-sm border-t border-b border-rg-border py-3">
                <div className="flex justify-between text-rg-muted-on-white">
                  <span>Subtotal</span>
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

              {paymentMethod === 'online' && totals.totalSavings > 0 && (
                <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2.5 text-xs font-extrabold text-emerald-800">
                  <BadgePercent className="w-4 h-4 shrink-0" />
                  <span>You saved {formatINR(totals.totalSavings)} on this order!</span>
                </div>
              )}

              <div className="flex justify-between items-center">
                <span className="text-base font-bold text-rg-rosewood">Total Payable</span>
                <span className="text-2xl font-extrabold text-rg-accent">
                  {formatINR(totals.total)}
                </span>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 py-3.5 px-5 rounded-xl bg-rg-primary hover:bg-rg-primary-hover disabled:opacity-60 text-white font-bold text-base shadow-sm transition-colors"
              >
                {submitting ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : paymentMethod === 'online' ? (
                  <CreditCard className="w-5 h-5" />
                ) : (
                  <Truck className="w-5 h-5" />
                )}
                <span>
                  {submitting
                    ? 'Processing...'
                    : paymentMethod === 'online'
                      ? `Pay ${formatINR(totals.total)} Securely`
                      : `Place Order (COD) ${formatINR(totals.total)}`}
                </span>
              </button>

              <p className="text-[11px] text-center text-rg-muted-on-white leading-relaxed">
                By placing the order you agree to our{' '}
                <Link href="/terms-and-conditions" className="text-rg-accent font-semibold hover:underline">
                  Terms
                </Link>
                ,{' '}
                <Link href="/privacy-policy" className="text-rg-accent font-semibold hover:underline">
                  Privacy Policy
                </Link>
                , and{' '}
                <Link href="/refund-and-return-policy" className="text-rg-accent font-semibold hover:underline">
                  Refund Policy
                </Link>
                .
              </p>

              <p className="flex items-center justify-center gap-1.5 text-[11px] text-rg-muted-on-white">
                <Lock className="w-3.5 h-3.5 text-emerald-600" />
                <span>256-bit SSL encrypted checkout · Secure payments powered by Razorpay</span>
              </p>
            </aside>
          </form>
        )}
      </main>

      <TrustFooter settings={settings} />
    </div>
  );
}
