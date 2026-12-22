'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, CheckCircle2, Loader2, Package, Search, Truck } from 'lucide-react';
import { EarnedCouponCard } from '@/components/EarnedCouponCard';
import { StoreHeader } from '@/components/StoreHeader';
import { TrustFooter } from '@/components/TrustFooter';
import { useStoreSettings } from '@/context/StoreSettingsContext';
import { formatINR } from '@/lib/format';
import {
  isOnlinePaymentMethod,
  normalizeOrderStatus,
  ORDER_STATUS_LABELS,
} from '@/lib/pricing';
import type { Coupon, OrderItemSnapshot, OrderStatus } from '@/types/store';

interface TrackedOrder {
  order_number: string;
  customer_name: string;
  city: string;
  state: string;
  pincode: string;
  items: OrderItemSnapshot[];
  subtotal: number;
  coupon_code?: string;
  coupon_discount?: number;
  discount_amount?: number;
  prepaid_discount: number;
  delivery_charge?: number;
  shipping_charge?: number;
  total_amount: number;
  payment_method: string;
  payment_status: string;
  order_status: string;
  courier_name?: string | null;
  tracking_number?: string | null;
  estimated_delivery_date?: string | null;
  created_at: string;
}

const STEPS: Exclude<OrderStatus, 'cancelled'>[] = [
  'placed',
  'confirmed',
  'packed',
  'shipped',
  'delivered',
];

export default function TrackOrderPage() {
  const settings = useStoreSettings();
  const [orderNumber, setOrderNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [earnedCoupon, setEarnedCoupon] = useState<Coupon | null>(null);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const qOrder = params.get('order');
      if (qOrder) setOrderNumber(qOrder.toUpperCase());
    } catch {
      // Ignore
    }
  }, []);

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setOrder(null);
    setEarnedCoupon(null);
    setLoading(true);
    try {
      const res = await fetch('/api/orders/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderNumber, phone }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Order not found.');
        return;
      }
      setOrder(data.order as TrackedOrder);
      setEarnedCoupon((data.earnedCoupon as Coupon | null) ?? null);
    } catch {
      setError('Network error looking up order.');
    } finally {
      setLoading(false);
    }
  };

  const normalizedStatus = order ? normalizeOrderStatus(order.order_status) : 'placed';
  const currentStepIdx =
    order && normalizedStatus !== 'cancelled' ? STEPS.indexOf(normalizedStatus) : -1;

  return (
    <div className="min-h-screen flex flex-col bg-rg-blush text-rg-rosewood">
      <StoreHeader />

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
        <nav className="text-xs text-rg-muted flex items-center gap-2">
          <Link href="/" className="font-semibold text-rg-accent hover:underline">
            Home
          </Link>
          <span>/</span>
          <span className="text-rg-rosewood font-medium">Track Order</span>
        </nav>

        <div className="rounded-2xl border border-rg-border bg-white p-6 sm:p-8 space-y-4 shadow-xs">
          <div className="flex items-center gap-2.5">
            <Package className="w-6 h-6 text-rg-accent" />
            <h1 className="font-heading text-2xl font-bold text-rg-rosewood">
              Track Your Order
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-rg-muted-on-white">
            Enter your Order ID (e.g. CG-10001) and the 10-digit mobile number used at checkout.
          </p>

          <form onSubmit={handleTrack} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value.toUpperCase())}
              placeholder="Order ID (CG-10001)"
              className="px-3.5 py-2.5 rounded-xl border border-rg-border bg-rg-blush/50 text-sm text-rg-rosewood uppercase"
            />
            <input
              type="tel"
              required
              maxLength={10}
              value={phone}
              onChange={(e) =>
                setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))
              }
              placeholder="10-digit Mobile Number"
              className="px-3.5 py-2.5 rounded-xl border border-rg-border bg-rg-blush/50 text-sm text-rg-rosewood"
            />
            <button
              type="submit"
              disabled={loading}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white text-sm font-bold"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Search className="w-4 h-4" />
              )}
              <span>Track Order</span>
            </button>
          </form>

          {error && (
            <div className="flex items-center gap-2 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700 font-medium">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {order && (
          <div className="rounded-2xl border border-rg-border bg-white p-6 space-y-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rg-border pb-4">
              <div>
                <p className="text-xs text-rg-muted-on-white">Order Number</p>
                <p className="text-lg font-extrabold text-rg-rosewood font-mono">
                  {order.order_number}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-rg-muted-on-white">Destination</p>
                <p className="text-sm font-bold text-rg-rosewood">
                  {order.city}, {order.state} - {order.pincode}
                </p>
              </div>
            </div>

            {(order.estimated_delivery_date || order.tracking_number) && (
              <div className="flex flex-wrap gap-3 rounded-xl bg-rg-blush/60 border border-rg-border px-4 py-3 text-xs">
                {order.estimated_delivery_date && (
                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                    <Truck className="w-4 h-4" />
                    Estimated Delivery: {order.estimated_delivery_date}
                  </span>
                )}
                {order.tracking_number && (
                  <span className="font-mono font-bold text-rg-rosewood">
                    Tracking #: {order.tracking_number}
                  </span>
                )}
              </div>
            )}

            {normalizedStatus === 'cancelled' ? (
              <p className="rounded-xl bg-red-50 text-red-700 p-3 text-sm font-bold text-center">
                This order has been cancelled.
              </p>
            ) : (
              <div className="grid grid-cols-5 gap-1.5 sm:gap-2 text-center">
                {STEPS.map((step, idx) => {
                  const done = idx <= currentStepIdx;
                  return (
                    <div key={step} className="space-y-1.5">
                      <div
                        className={`w-8 h-8 rounded-full mx-auto flex items-center justify-center ${
                          done
                            ? 'bg-emerald-600 text-white'
                            : 'bg-rg-tile text-rg-muted-on-white'
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                      </div>
                      <p
                        className={`text-[11px] sm:text-xs font-bold ${
                          done ? 'text-rg-rosewood' : 'text-rg-muted-on-white'
                        }`}
                      >
                        {ORDER_STATUS_LABELS[step]}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="space-y-2 border-t border-rg-border pt-4 text-xs sm:text-sm">
              {order.items.map((item, i) => (
                <div key={i} className="flex justify-between">
                  <span className="text-rg-rosewood">
                    {item.name} × {item.quantity}
                  </span>
                  <span className="font-bold">
                    {formatINR(item.price * item.quantity)}
                  </span>
                </div>
              ))}
              <div className="pt-2 border-t border-rg-border/70 space-y-1">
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
                {(order.coupon_discount ?? 0) > 0 && (
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>Coupon{order.coupon_code ? ` (${order.coupon_code})` : ''}</span>
                    <span>-{formatINR(order.coupon_discount ?? 0)}</span>
                  </div>
                )}
                {(() => {
                  const savedDelivery =
                    order.delivery_charge ?? order.shipping_charge ?? 0;
                  return (
                    <div className="flex justify-between items-start gap-2 text-rg-muted-on-white">
                      <span className="inline-flex items-center gap-1.5">
                        <span>Shipping</span>
                        {savedDelivery === 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold uppercase">
                            FREE SHIPPING
                          </span>
                        )}
                      </span>
                      <span className="text-right">
                        {savedDelivery === 0 ? (
                          <span>
                            <span className="text-emerald-700 font-extrabold">FREE</span>
                            {settings.shipping_charge > 0 && (
                              <span className="block text-[11px] text-emerald-700 font-semibold">
                                You saved {formatINR(settings.shipping_charge)}
                              </span>
                            )}
                          </span>
                        ) : (
                          <span>
                            <span className="font-semibold text-rg-rosewood">
                              {formatINR(savedDelivery)}
                            </span>
                            <span className="block text-[11px] text-rg-muted-on-white">
                              Free on orders ₹{settings.free_shipping_limit} and above
                            </span>
                          </span>
                        )}
                      </span>
                    </div>
                  );
                })()}
              </div>
              <div className="flex justify-between font-extrabold text-rg-accent pt-2 border-t border-rg-border">
                <span>
                  {isOnlinePaymentMethod(order.payment_method)
                    ? `Online (${order.payment_status.toUpperCase()})`
                    : `COD (${order.payment_status.replace('_', ' ').toUpperCase()})`}
                </span>
                <span>{formatINR(order.total_amount)}</span>
              </div>
            </div>

            {earnedCoupon && <EarnedCouponCard coupon={earnedCoupon} />}
          </div>
        )}
      </main>

      <TrustFooter />
    </div>
  );
}
