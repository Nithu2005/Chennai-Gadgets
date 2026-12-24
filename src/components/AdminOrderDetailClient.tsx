'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Gift,
  Loader2,
  MapPin,
  MessageSquare,
  Phone,
  Printer,
  RefreshCw,
  Save,
  Tag,
  Truck,
} from 'lucide-react';
import { useAdminLiveAlerts } from '@/components/AdminLiveAlertsProvider';
import { WhatsAppIcon } from '@/components/StoreLogo';
import { COURIER_OPTIONS, getCourierTrackingUrl } from '@/lib/couriers';
import { formatINR } from '@/lib/format';
import {
  buildCustomerWhatsAppInvoiceHref,
  formatSellerShippingLabelText,
} from '@/lib/orders/invoice-and-label';
import {
  isOnlinePaymentMethod,
  normalizeOrderStatus,
  ORDER_STATUS_LABELS,
} from '@/lib/pricing';
import { SITE_CONFIG } from '@/lib/siteConfig';
import type {
  Coupon,
  MessageLogRecord,
  OrderEventRecord,
  OrderRecord,
  OrderStatus,
} from '@/types/store';

function formatIST(iso: string): string {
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

const ACTION_BUTTONS: Array<{
  status: OrderStatus;
  label: string;
  tone: string;
}> = [
  { status: 'confirmed', label: 'Confirm', tone: 'bg-blue-600 hover:bg-blue-700 text-white' },
  { status: 'packed', label: 'Packed', tone: 'bg-amber-600 hover:bg-amber-700 text-white' },
  { status: 'shipped', label: 'Shipped', tone: 'bg-indigo-600 hover:bg-indigo-700 text-white' },
  { status: 'delivered', label: 'Delivered', tone: 'bg-emerald-600 hover:bg-emerald-700 text-white' },
  { status: 'cancelled', label: 'Cancel', tone: 'bg-red-600 hover:bg-red-700 text-white' },
];

export function AdminOrderDetailClient({
  initialOrder,
  initialEvents,
  initialEarnedCoupon = null,
  initialMessageLogs = [],
  initialUsedCoupon = null,
  backHref = '/admin/orders',
  initialPrintMode = 'all',
}: {
  initialOrder: OrderRecord;
  initialEvents: OrderEventRecord[];
  initialEarnedCoupon?: Coupon | null;
  initialMessageLogs?: MessageLogRecord[];
  initialUsedCoupon?: Coupon | null;
  backHref?: string;
  initialPrintMode?: 'all' | 'label';
}) {
  const router = useRouter();
  const alerts = useAdminLiveAlerts();
  const [order, setOrder] = useState<OrderRecord>(initialOrder);
  const [events, setEvents] = useState<OrderEventRecord[]>(initialEvents);
  const [earnedCoupon] = useState<Coupon | null>(initialEarnedCoupon);
  const [messageLogs, setMessageLogs] = useState<MessageLogRecord[]>(initialMessageLogs);
  const [resendingCoupon, setResendingCoupon] = useState(false);
  const [courierDraft, setCourierDraft] = useState(
    initialOrder.courier_name || ''
  );
  const [trackingDraft, setTrackingDraft] = useState(
    initialOrder.tracking_number || ''
  );
  const [notesDraft, setNotesDraft] = useState(initialOrder.owner_notes || '');
  const [saving, setSaving] = useState(false);
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [copiedLabel, setCopiedLabel] = useState(false);
  const [copiedTracking, setCopiedTracking] = useState(false);
  const [printMode, setPrintMode] = useState<'all' | 'label'>(initialPrintMode);

  useEffect(() => {
    if (initialPrintMode === 'label') {
      const id = window.setTimeout(() => window.print(), 250);
      return () => window.clearTimeout(id);
    }
  }, [initialPrintMode]);
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const syncedOrderIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (syncedOrderIdRef.current === initialOrder.id) return;
    syncedOrderIdRef.current = initialOrder.id;
    alerts?.markOrderSeen(initialOrder.id);
    alerts?.upsertOrderInFeed(initialOrder);
  }, [initialOrder, alerts]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Ensure browser Back button returns to the orders list even when opened directly
  // in a fresh tab (e.g. from an email link or push notification with no in-app history).
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const cameFromOrdersList =
      backHref.startsWith('/admin/orders?') ||
      document.referrer.includes('/admin/orders') ||
      document.referrer.includes('/admin');

    if (!cameFromOrdersList && window.history.length <= 2) {
      try {
        window.history.pushState({ cgDirectOrderView: true }, '', window.location.href);
        const onPopState = () => {
          router.push(backHref);
        };
        window.addEventListener('popstate', onPopState);
        return () => window.removeEventListener('popstate', onPopState);
      } catch {
        return;
      }
    }
  }, [backHref, router]);

  const showToast = (msg: string) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setSavedToast(msg);
    toastTimerRef.current = window.setTimeout(() => {
      setSavedToast(null);
    }, 2600);
  };

  const patchOrder = async (
    payload: Record<string, unknown>,
    okMessage: string,
    toastLabel?: string
  ) => {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(order.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || 'Update failed.' });
        return;
      }
      const nextOrder = data.order as OrderRecord;
      setOrder(nextOrder);
      if (nextOrder.courier_name !== undefined) {
        setCourierDraft(nextOrder.courier_name || '');
      }
      if (nextOrder.tracking_number !== undefined) {
        setTrackingDraft(nextOrder.tracking_number || '');
      }
      if (Array.isArray(data.events)) {
        setEvents(data.events as OrderEventRecord[]);
      }
      alerts?.upsertOrderInFeed(nextOrder);
      setFeedback({ type: 'ok', text: okMessage });
      if (toastLabel) {
        showToast(toastLabel);
      }
    } catch {
      setFeedback({ type: 'err', text: 'Network error updating order.' });
    } finally {
      setSaving(false);
    }
  };

  const sortedEvents = useMemo(
    () =>
      [...events].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      ),
    [events]
  );

  const normStatus = normalizeOrderStatus(order.order_status);
  const isOnline = isOnlinePaymentMethod(order.payment_method);
  const cleanPhone = order.customer_phone.replace(/\D/g, '').slice(-10);
  const fullAddress = `${order.customer_name}, ${order.shipping_address}, ${order.city}, ${order.state} - ${order.pincode}. Mobile: ${cleanPhone}`;
  const shippingLabelText = useMemo(() => formatSellerShippingLabelText(order), [order]);
  const waCustomerHref = `https://api.whatsapp.com/send?phone=91${cleanPhone}&text=${encodeURIComponent(
    `Hi ${order.customer_name}, update regarding your Chennai Gadgets order ${order.order_number} (Status: ${ORDER_STATUS_LABELS[normStatus]}${
      order.tracking_number
        ? `, Tracking${order.courier_name ? ` (${order.courier_name})` : ''}: ${order.tracking_number}`
        : ''
    }).`
  )}`;
  const waInvoiceHref = useMemo(
    () => buildCustomerWhatsAppInvoiceHref(order),
    [order]
  );

  const savedTrackUrl = getCourierTrackingUrl(
    order.courier_name,
    order.tracking_number
  );

  const handleCopyAddress = async () => {
    try {
      await navigator.clipboard.writeText(fullAddress);
      setCopiedAddr(true);
      window.setTimeout(() => setCopiedAddr(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const handleCopyShippingLabel = async () => {
    try {
      await navigator.clipboard.writeText(shippingLabelText);
      setCopiedLabel(true);
      window.setTimeout(() => setCopiedLabel(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const triggerPrint = (mode: 'all' | 'label') => {
    setPrintMode(mode);
    window.setTimeout(() => window.print(), 60);
  };

  const handleCopyTracking = async () => {
    const code = (order.tracking_number || '').trim();
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedTracking(true);
      window.setTimeout(() => setCopiedTracking(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const handleResendEarnedCoupon = async () => {
    if (!earnedCoupon) return;
    setResendingCoupon(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/coupons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'resend', couponId: earnedCoupon.id }),
      });
      const data = await res.json();
      if (Array.isArray(data.messageLogs)) {
        setMessageLogs(data.messageLogs as MessageLogRecord[]);
      }
      if (data.ok) {
        setFeedback({ type: 'ok', text: `Coupon ${earnedCoupon.code} resent.` });
        showToast('Resent');
      } else {
        setFeedback({
          type: 'err',
          text:
            data.reason === 'channel not configured'
              ? 'WhatsApp / SMS credentials are not configured yet.'
              : `Message resend status: ${data.reason || 'failed'}`,
        });
      }
    } catch {
      setFeedback({ type: 'err', text: 'Network error resending coupon.' });
    } finally {
      setResendingCoupon(false);
    }
  };

  return (
    <div className="min-h-screen bg-rg-blush text-rg-rosewood pb-12">
      {/* Top Sticky Bar (higher z-index z-30 than main content z-10) */}
      <header className="sticky top-0 z-30 bg-white border-b border-rg-border px-4 sm:px-6 py-3 print:hidden">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <Link
              href={backHref}
              className="relative z-10 min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rg-tile hover:bg-rg-border text-xs font-bold text-rg-rosewood focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rg-accent focus-visible:ring-offset-2 shrink-0"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>All Orders</span>
            </Link>
            <div>
              <h1 className="font-mono text-base sm:text-xl font-extrabold text-rg-rosewood">
                {order.order_number}
              </h1>
              <p className="text-[11px] text-rg-muted-on-white">
                {formatIST(order.created_at)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href={`/admin/orders/${encodeURIComponent(order.id)}/label`}
              target="_blank"
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-xs font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rg-accent focus-visible:ring-offset-2"
            >
              <Printer className="w-4 h-4" />
              <span>Print Shipping Label</span>
            </Link>
            <button
              type="button"
              onClick={() => triggerPrint('all')}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rg-border bg-white hover:bg-rg-tile text-xs font-bold text-rg-rosewood focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rg-accent focus-visible:ring-offset-2"
            >
              <Printer className="w-4 h-4" />
              <span>Print Packing Slip</span>
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-5">
        {feedback && (
          <div
            role="status"
            className={`rounded-xl border px-4 py-3 text-xs sm:text-sm font-bold ${
              feedback.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-700'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Badges Summary */}
        <section
          className={`rounded-2xl bg-white border border-rg-border p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 ${
            printMode === 'label' ? 'print:hidden' : ''
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`px-3 py-1 rounded-full text-xs font-extrabold uppercase ${
                isOnline
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {isOnline ? 'PAID ONLINE' : 'COD'} · {order.payment_status.replace('_', ' ')}
            </span>
            <span className="px-3 py-1 rounded-full bg-rg-tile text-rg-accent text-xs font-extrabold uppercase">
              Status: {ORDER_STATUS_LABELS[normStatus]}
            </span>
            {(order.delivery_charge ?? order.shipping_charge ?? 0) === 0 && (
              <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-extrabold uppercase">
                Free shipping
              </span>
            )}
            {order.razorpay_payment_id && (
              <span className="font-mono text-[11px] text-rg-muted-on-white">
                Razorpay: {order.razorpay_payment_id}
              </span>
            )}
          </div>

          <p className="text-lg sm:text-xl font-extrabold text-rg-accent">
            Total: {formatINR(order.total_amount)}
          </p>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left 7 cols: Customer, Items, Timeline */}
          <div className="lg:col-span-7 space-y-5">
            {/* Customer & Address */}
            <section
              className={`rounded-2xl bg-white border border-rg-border p-4 sm:p-5 space-y-3 ${
                printMode === 'label' ? 'print:border-0 print:p-0 print:bg-transparent' : ''
              }`}
            >
              <div
                className={`flex items-center justify-between gap-2 ${
                  printMode === 'label' ? 'print:hidden' : ''
                }`}
              >
                <h2 className="font-heading text-base font-bold text-rg-rosewood inline-flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-rg-accent" />
                  <span>Customer &amp; Delivery Address</span>
                </h2>
                <button
                  type="button"
                  onClick={handleCopyAddress}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rg-tile hover:bg-rg-border text-xs font-bold text-rg-rosewood print:hidden"
                >
                  {copiedAddr ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy address</span>
                    </>
                  )}
                </button>
              </div>

              <div
                className={`text-xs sm:text-sm space-y-1 ${
                  printMode === 'label' ? 'print:hidden' : ''
                }`}
              >
                <p className="font-extrabold text-rg-rosewood">{order.customer_name}</p>
                <p className="text-rg-muted-on-white">
                  {order.shipping_address}, {order.city}, {order.state} -{' '}
                  <strong className="text-rg-rosewood">{order.pincode}</strong>
                </p>
                {order.customer_email && (
                  <p className="text-rg-muted-on-white">Email: {order.customer_email}</p>
                )}
              </div>

              <div className="flex flex-wrap gap-2 pt-1 print:hidden">
                <a
                  href={`tel:+91${cleanPhone}`}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white text-xs font-bold"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Call {cleanPhone}</span>
                </a>
                <a
                  href={waInvoiceHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rg-wa hover:bg-rg-wa-hover text-white text-xs font-bold shadow-xs"
                >
                  <WhatsAppIcon className="w-4 h-4" />
                  <span>Send Invoice on WhatsApp</span>
                </a>
                <a
                  href={waCustomerHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-emerald-600 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 text-xs font-bold"
                >
                  <WhatsAppIcon className="w-4 h-4" />
                  <span>Quick Status Update</span>
                </a>
              </div>

              {/* Courier-Ready Shipping Label Card */}
              <div className="mt-3 rounded-xl border-2 border-dashed border-rg-rosewood/40 bg-rg-blush/40 p-4 space-y-2.5 print:border-solid print:border-black print:bg-white print:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
                  <p className="text-xs font-extrabold uppercase tracking-wide text-rg-rosewood inline-flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5 text-rg-accent" />
                    <span>Ready-to-Ship Address Label</span>
                  </p>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleCopyShippingLabel}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-rg-border hover:bg-rg-tile text-xs font-bold text-rg-rosewood"
                    >
                      {copiedLabel ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                          <span>Label Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Shipping Label</span>
                        </>
                      )}
                    </button>
                    <Link
                      href={`/admin/orders/${encodeURIComponent(order.id)}/label`}
                      target="_blank"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rg-primary hover:bg-rg-primary-hover text-white text-xs font-bold"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print Label</span>
                    </Link>
                  </div>
                </div>

                <div className="rounded-lg bg-white border border-rg-border p-3.5 text-xs sm:text-sm space-y-2 print:border-2 print:border-black">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rg-border pb-2 print:border-black">
                    <span className="font-mono font-extrabold text-rg-rosewood">
                      ORDER: {order.order_number}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded font-extrabold text-[11px] uppercase ${
                        isOnline
                          ? 'bg-emerald-100 text-emerald-800 print:border print:border-black'
                          : 'bg-amber-100 text-amber-900 print:border print:border-black'
                      }`}
                    >
                      {isOnline
                        ? 'PREPAID (DO NOT COLLECT CASH)'
                        : `COD — COLLECT ${formatINR(order.total_amount)}`}
                    </span>
                  </div>

                  <div>
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-rg-muted-on-white">
                      Deliver To:
                    </p>
                    <p className="text-sm sm:text-base font-extrabold text-rg-rosewood uppercase">
                      {order.customer_name}
                    </p>
                    <p className="text-xs sm:text-sm text-rg-rosewood">
                      {order.shipping_address}
                    </p>
                    <p className="text-sm font-extrabold text-rg-rosewood">
                      {order.city}, {order.state} —{' '}
                      <span className="font-mono underline">{order.pincode}</span>
                    </p>
                    <p className="text-xs sm:text-sm font-bold text-rg-rosewood mt-0.5">
                      Mobile: <span className="font-mono">{cleanPhone}</span>
                    </p>
                  </div>

                  <div className="border-t border-rg-border pt-2 text-[11px] text-rg-muted-on-white print:border-black">
                    <p className="font-semibold text-rg-rosewood">
                      Items ({order.items.reduce((s, i) => s + (i.quantity || 1), 0)}):{' '}
                      {order.items.map((i) => `${i.name} ×${i.quantity}`).join(', ')}
                    </p>
                    <p className="mt-1">
                      <strong>From:</strong> {SITE_CONFIG.name}, {SITE_CONFIG.address} · Ph:{' '}
                      {SITE_CONFIG.phoneDisplay}
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* Items */}
            <section
              className={`rounded-2xl bg-white border border-rg-border p-4 sm:p-5 space-y-3 ${
                printMode === 'label' ? 'print:hidden' : ''
              }`}
            >
              <h2 className="font-heading text-base font-bold text-rg-rosewood">
                Items ({order.items.length})
              </h2>

              <div className="divide-y divide-rg-border">
                {order.items.map((item, idx) => (
                  <div
                    key={`${item.product_id}-${idx}`}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {item.image_url && (
                        <div className="relative w-12 h-12 rounded-xl border border-rg-border bg-white shrink-0 overflow-hidden p-1">
                          <Image
                            src={item.image_url}
                            alt={item.name}
                            fill
                            sizes="48px"
                            className="object-contain"
                          />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-bold text-rg-rosewood line-clamp-2">
                          {item.name}
                        </p>
                        <p className="text-[11px] text-rg-muted-on-white">
                          {formatINR(item.price)} × <strong>{item.quantity}</strong>
                        </p>
                      </div>
                    </div>
                    <span className="text-sm font-extrabold text-rg-rosewood shrink-0">
                      {formatINR(item.price * item.quantity)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-rg-border space-y-1 text-xs sm:text-sm">
                <div className="flex justify-between text-rg-muted-on-white">
                  <span>Subtotal</span>
                  <span>{formatINR(order.subtotal)}</span>
                </div>
                {order.prepaid_discount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-bold">
                    <span>Prepaid Discount</span>
                    <span>-{formatINR(order.prepaid_discount)}</span>
                  </div>
                )}
                {order.coupon_discount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>Coupon{order.coupon_code ? ` (${order.coupon_code})` : ''}</span>
                    <span>-{formatINR(order.coupon_discount)}</span>
                  </div>
                )}
                {order.prepaid_discount === 0 &&
                  order.coupon_discount === 0 &&
                  order.discount_amount > 0 && (
                    <div className="flex justify-between text-emerald-700 font-bold">
                      <span>Discount</span>
                      <span>-{formatINR(order.discount_amount)}</span>
                    </div>
                  )}
                <div className="flex justify-between text-rg-muted-on-white">
                  <span>Delivery</span>
                  <span>
                    {(order.delivery_charge ?? order.shipping_charge ?? 0) === 0 ? (
                      <span className="text-emerald-700 font-bold">
                        FREE (Free shipping applied)
                      </span>
                    ) : (
                      formatINR(
                        order.delivery_charge ?? order.shipping_charge ?? 0
                      )
                    )}
                  </span>
                </div>
                <div className="flex justify-between font-extrabold text-base text-rg-accent pt-1.5 border-t border-rg-border">
                  <span>Grand Total</span>
                  <span>{formatINR(order.total_amount)}</span>
                </div>
              </div>
            </section>

            {/* Coupon Used & Coupon Earned Blocks */}
            {(initialUsedCoupon || order.coupon_code || earnedCoupon) && (
              <section className="rounded-2xl bg-white border border-rg-border p-4 sm:p-5 space-y-4 print:hidden">
                {(initialUsedCoupon || order.coupon_code) && (
                  <div className="space-y-1.5">
                    <h2 className="font-heading text-sm font-bold text-rg-rosewood inline-flex items-center gap-1.5">
                      <Tag className="w-4 h-4 text-rg-accent" />
                      <span>Coupon Used on This Order</span>
                    </h2>
                    <div className="rounded-xl bg-rg-blush/70 border border-rg-border px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-extrabold text-rg-rosewood">
                        {initialUsedCoupon?.code || order.coupon_code}
                      </span>
                      <span className="font-bold text-emerald-700">
                        -{formatINR(order.coupon_discount || 0)} discount applied
                      </span>
                    </div>
                  </div>
                )}

                {earnedCoupon && (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="font-heading text-sm font-bold text-rg-rosewood inline-flex items-center gap-1.5">
                        <Gift className="w-4 h-4 text-rg-accent" />
                        <span>Coupon Earned from This Order</span>
                      </h2>
                      <button
                        type="button"
                        disabled={resendingCoupon}
                        onClick={handleResendEarnedCoupon}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rg-primary hover:bg-rg-primary-hover text-white text-xs font-bold disabled:opacity-50"
                      >
                        {resendingCoupon ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3.5 h-3.5" />
                        )}
                        <span>Resend</span>
                      </button>
                    </div>

                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono font-extrabold text-sm text-emerald-900">
                          {earnedCoupon.code}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-white border border-emerald-300 text-[10px] font-extrabold uppercase text-emerald-800">
                          {earnedCoupon.status || (earnedCoupon.is_active ? 'active' : 'voided')}
                        </span>
                      </div>
                      <p className="text-emerald-900">
                        Value:{' '}
                        <strong>
                          {earnedCoupon.discount_type === 'percent'
                            ? `${earnedCoupon.discount_value}% OFF`
                            : formatINR(earnedCoupon.discount_value)}
                        </strong>{' '}
                        · Min order {formatINR(earnedCoupon.min_order)}
                        {earnedCoupon.expires_at
                          ? ` · Expires ${formatIST(earnedCoupon.expires_at)}`
                          : ''}
                      </p>
                      <p className="text-[11px] text-rg-muted-on-white">
                        WhatsApp/SMS consent:{' '}
                        <strong>{order.consent_messages ? 'Opted in' : 'Not ticked (on page & email only)'}</strong>
                      </p>

                      {messageLogs.length > 0 && (
                        <div className="pt-2 border-t border-emerald-200/80 space-y-1">
                          {messageLogs.slice(0, 4).map((log) => (
                            <div
                              key={log.id}
                              className="flex flex-wrap items-center justify-between gap-2 text-[11px]"
                            >
                              <span className="inline-flex items-center gap-1 font-semibold uppercase text-rg-rosewood">
                                <MessageSquare className="w-3 h-3 text-rg-accent" />
                                <span>{log.channel}</span>
                                <span className="text-rg-muted-on-white font-normal lowercase">
                                  ({log.to_phone})
                                </span>
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full font-extrabold ${
                                  log.status === 'sent' || log.status === 'delivered'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : log.status === 'failed'
                                      ? 'bg-red-100 text-red-700'
                                      : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {log.status === 'failed'
                                  ? 'Message failed'
                                  : log.status}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* Order Events Timeline (newest first, in IST) */}
            <section className="rounded-2xl bg-white border border-rg-border p-4 sm:p-5 space-y-3 print:hidden">
              <h2 className="font-heading text-base font-bold text-rg-rosewood inline-flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-rg-accent" />
                <span>Order Events Timeline ({sortedEvents.length})</span>
              </h2>

              {sortedEvents.length === 0 ? (
                <p className="text-xs text-rg-muted-on-white">
                  No events logged yet.
                </p>
              ) : (
                <ol className="space-y-2.5 border-l-2 border-rg-border ml-2 pl-4">
                  {sortedEvents.map((ev) => (
                    <li key={ev.id} className="relative text-xs">
                      <span className="w-2.5 h-2.5 rounded-full bg-rg-accent absolute -left-[21px] top-1" />
                      <p className="font-bold text-rg-rosewood uppercase text-[11px]">
                        {ev.event.replace(/_/g, ' ')}
                      </p>
                      {ev.detail && (
                        <p className="text-rg-muted-on-white mt-0.5">{ev.detail}</p>
                      )}
                      <p className="text-[10px] text-rg-muted mt-0.5">
                        {formatIST(ev.created_at)}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>

          {/* Right 5 cols: Seller Controls */}
          <div className="lg:col-span-5 space-y-5 print:hidden">
            {/* Status Buttons */}
            <section className="rounded-2xl bg-white border border-rg-border p-4 sm:p-5 space-y-3">
              <h2 className="font-heading text-base font-bold text-rg-rosewood">
                Update Order Status
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {ACTION_BUTTONS.map((btn) => {
                  const isCurrent = normStatus === btn.status;
                  return (
                    <button
                      key={btn.status}
                      type="button"
                      disabled={saving || isCurrent}
                      onClick={() => {
                        if (
                          btn.status === 'cancelled' &&
                          !window.confirm(
                            `Cancel order ${order.order_number} and restore stock?`
                          )
                        ) {
                          return;
                        }
                        const payload: Record<string, unknown> = {
                          order_status: btn.status,
                        };
                        if (btn.status === 'shipped') {
                          if (courierDraft) payload.courier_name = courierDraft;
                          if (trackingDraft.trim()) {
                            payload.tracking_number = trackingDraft.trim();
                          }
                        }
                        void patchOrder(
                          payload,
                          `Order marked ${ORDER_STATUS_LABELS[btn.status]}.`,
                          'Saved'
                        );
                      }}
                      className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold transition-opacity disabled:opacity-45 ${btn.tone}`}
                    >
                      {isCurrent ? `✓ ${btn.label}` : btn.label}
                    </button>
                  );
                })}
              </div>

              {(order.payment_status === 'cod_pending' ||
                order.payment_status === 'cod') && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    void patchOrder(
                      { payment_status: 'cod_collected' },
                      'Marked COD as collected!',
                      'Saved'
                    )
                  }
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Mark COD as Collected ({formatINR(order.total_amount)})</span>
                </button>
              )}
            </section>

            {/* Courier & Tracking Number */}
            <section className="rounded-2xl bg-white border border-rg-border p-4 sm:p-5 space-y-3">
              <h2 className="font-heading text-base font-bold text-rg-rosewood inline-flex items-center gap-1.5">
                <Truck className="w-4 h-4 text-rg-accent" />
                <span>Tracking Number</span>
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                <select
                  aria-label="Courier"
                  value={courierDraft}
                  onChange={(e) => setCourierDraft(e.target.value)}
                  className="sm:col-span-2 min-h-[44px] px-3 py-2 rounded-xl border border-rg-border bg-white text-sm text-rg-rosewood"
                >
                  <option value="">Courier (optional)</option>
                  {COURIER_OPTIONS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={trackingDraft}
                  onChange={(e) => setTrackingDraft(e.target.value)}
                  placeholder="AWB / Courier Tracking ID"
                  className="sm:col-span-3 min-h-[44px] px-3.5 py-2 rounded-xl border border-rg-border text-sm"
                />
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  void patchOrder(
                    {
                      courier_name: courierDraft,
                      tracking_number: trackingDraft,
                    },
                    'Tracking number saved.',
                    'Saved'
                  )
                }
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white text-xs font-bold"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>Save Tracking Number</span>
              </button>

              {order.tracking_number && (
                <div className="rounded-xl border border-rg-border bg-rg-blush/70 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    {order.courier_name && (
                      <span className="inline-block mr-2 px-2 py-0.5 rounded bg-rg-tile text-rg-accent font-extrabold text-[10px] uppercase">
                        {order.courier_name}
                      </span>
                    )}
                    <span className="font-mono font-bold text-rg-rosewood break-all">
                      {order.tracking_number}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={handleCopyTracking}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-rg-border hover:bg-rg-tile text-xs font-bold text-rg-rosewood"
                    >
                      {copiedTracking ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                          <span>Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                    {savedTrackUrl && (
                      <a
                        href={savedTrackUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rg-primary hover:bg-rg-primary-hover text-white text-xs font-bold"
                      >
                        <span>Track parcel</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              )}
            </section>

            {/* Private Owner Notes */}
            <section className="rounded-2xl bg-white border border-rg-border p-4 sm:p-5 space-y-3">
              <h2 className="font-heading text-base font-bold text-rg-rosewood">
                Private Owner Notes
              </h2>
              <textarea
                rows={4}
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                placeholder="Internal notes (never visible to customers)..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-rg-border text-sm"
              />
              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  void patchOrder(
                    { owner_notes: notesDraft },
                    'Owner notes saved.',
                    'Saved'
                  )
                }
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-rg-border bg-rg-tile hover:bg-rg-border text-rg-rosewood text-xs font-bold"
              >
                <Save className="w-4 h-4" />
                <span>Save Notes</span>
              </button>
            </section>
          </div>
        </div>

        {/* Bottom Back Link */}
        <div className="pt-2 print:hidden">
          <Link
            href={backHref}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-rg-border hover:bg-rg-tile text-xs font-bold text-rg-rosewood focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rg-accent focus-visible:ring-offset-2"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>All Orders</span>
          </Link>
        </div>
      </main>

      {savedToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 inline-flex items-center gap-2 rounded-xl bg-emerald-700 text-white px-4 py-2.5 text-xs font-bold shadow-xl pointer-events-none"
        >
          <Check className="w-4 h-4" />
          <span>{savedToast}</span>
        </div>
      )}
    </div>
  );
}
