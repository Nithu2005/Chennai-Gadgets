import Image from 'next/image';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { CheckCircle2, MapPin, Package, PackageCheck, Search, Truck } from 'lucide-react';
import { EarnedCouponCard } from '@/components/EarnedCouponCard';
import { StoreHeader } from '@/components/StoreHeader';
import { WhatsAppIcon } from '@/components/StoreLogo';
import { TrustFooter } from '@/components/TrustFooter';
import { getAuthenticatedOwner } from '@/lib/auth/owner';
import { fetchOrderCouponSummary } from '@/lib/coupons/post-purchase';
import { formatINR } from '@/lib/format';
import { buildCustomerWhatsAppInvoiceHref } from '@/lib/orders/invoice-and-label';
import {
  isOnlinePaymentMethod,
  normalizeOrderStatus,
  ORDER_STATUS_LABELS,
} from '@/lib/pricing';
import { verifyOrderReceiptToken } from '@/lib/razorpay';
import { fetchStoreSettings } from '@/lib/store-data';
import { createServiceRoleClient } from '@/lib/supabase/server';
import type { OrderItemSnapshot } from '@/types/store';

function maskPhone(phone: string): string {
  if (!phone || phone.length < 4) return '******';
  return `${phone.slice(0, 2)}******${phone.slice(-2)}`;
}

export async function OrderConfirmationView({
  orderNumberParam,
}: {
  orderNumberParam: string;
}) {
  const settings = await fetchStoreSettings();
  const service = createServiceRoleClient();
  const orderNumber = decodeURIComponent(orderNumberParam).toUpperCase();

  let order: {
    id: string;
    order_number: string;
    customer_name: string;
    customer_phone: string;
    shipping_address: string;
    city: string;
    state: string;
    pincode: string;
    items: OrderItemSnapshot[];
    subtotal: number;
    coupon_code?: string;
    prepaid_discount: number;
    coupon_discount: number;
    discount_amount: number;
    shipping_charge: number;
    delivery_charge: number;
    total_amount: number;
    total: number;
    payment_method: string;
    payment_status: string;
    order_status: string;
    estimated_delivery_date: string | null;
    tracking_number: string | null;
    created_at: string;
  } | null = null;

  let earnedCoupon: Awaited<ReturnType<typeof fetchOrderCouponSummary>>['earnedCoupon'] =
    null;

  if (service) {
    const { data } = await service
      .from('orders')
      .select(
        'id, order_number, customer_name, customer_phone, shipping_address, city, state, pincode, items, subtotal, coupon_code, prepaid_discount, coupon_discount, discount_amount, shipping_charge, delivery_charge, total_amount, total, payment_method, payment_status, order_status, estimated_delivery_date, tracking_number, created_at'
      )
      .eq('order_number', orderNumber)
      .maybeSingle();
    order = data;
    if (order?.id) {
      const couponSummary = await fetchOrderCouponSummary(service, order.id);
      earnedCoupon = couponSummary.earnedCoupon;
    }
  }

  const cookieVal = cookies().get('cg_order_receipt')?.value || '';
  const [cookieOrder, cookieToken] = cookieVal.split(':');
  const isOwner = Boolean(await getAuthenticatedOwner());
  const canViewFullAddress =
    isOwner ||
    (cookieOrder === orderNumber &&
      verifyOrderReceiptToken(orderNumber, cookieToken));

  const isOnline = isOnlinePaymentMethod(order?.payment_method);
  const totalPayable = order ? order.total_amount || order.total || 0 : 0;
  const totalSavings = order
    ? order.discount_amount ||
      (order.prepaid_discount || 0) + (order.coupon_discount || 0)
    : 0;
  const deliveryFee = order
    ? order.delivery_charge ?? order.shipping_charge ?? 0
    : 0;
  const statusLabel = order
    ? ORDER_STATUS_LABELS[normalizeOrderStatus(order.order_status)]
    : 'Placed';
  const items = Array.isArray(order?.items) ? order.items : [];

  return (
    <div className="min-h-screen flex flex-col bg-rg-blush text-rg-rosewood">
      <StoreHeader announcements={settings.announcements} />

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 py-8 sm:py-12">
        <div className="rounded-2xl border border-emerald-200 bg-white p-6 sm:p-8 space-y-6 shadow-xs">
          <div className="text-center space-y-3">
            <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-9 h-9" />
            </div>
            <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-rg-rosewood">
              {order?.payment_status === 'failed'
                ? 'Payment Incomplete'
                : 'Order Confirmed!'}
            </h1>
            <p className="text-sm text-rg-muted-on-white">
              Thank you{order?.customer_name ? `, ${order.customer_name}` : ''}! Your
              order{' '}
              <span className="font-mono font-extrabold text-rg-rosewood">
                {orderNumber}
              </span>{' '}
              has been recorded.
            </p>
          </div>

          {order && (
            <>
              <div className="rounded-xl bg-rg-blush/60 border border-rg-border p-4 text-xs sm:text-sm space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-rg-muted-on-white">Payment Summary</span>
                  <span
                    className={`font-extrabold ${
                      order.payment_status === 'paid' ||
                      order.payment_status === 'cod_collected'
                        ? 'text-emerald-700'
                        : 'text-rg-accent'
                    }`}
                  >
                    {isOnline
                      ? order.payment_status === 'paid'
                        ? `Paid online: ${formatINR(totalPayable)}${
                            totalSavings > 0
                              ? ` (you saved ${formatINR(totalSavings)})`
                              : ''
                          }`
                        : `Online (${order.payment_status.toUpperCase()})`
                      : `Pay ${formatINR(totalPayable)} on delivery (COD)`}
                  </span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-rg-muted-on-white">Order Status</span>
                  <span className="font-bold text-rg-rosewood">{statusLabel}</span>
                </div>

                {order.estimated_delivery_date && (
                  <div className="flex justify-between items-center">
                    <span className="inline-flex items-center gap-1 text-rg-muted-on-white">
                      <Truck className="w-3.5 h-3.5" />
                      <span>Estimated Delivery</span>
                    </span>
                    <span className="font-bold text-emerald-700">
                      {order.estimated_delivery_date}
                    </span>
                  </div>
                )}

                {order.tracking_number && (
                  <div className="flex justify-between items-center">
                    <span className="text-rg-muted-on-white">Tracking ID</span>
                    <span className="font-mono font-bold text-rg-rosewood">
                      {order.tracking_number}
                    </span>
                  </div>
                )}
              </div>

              {/* Delivery Address */}
              <div className="rounded-xl border border-rg-border p-4 text-xs sm:text-sm space-y-1">
                <p className="inline-flex items-center gap-1.5 font-bold text-rg-rosewood">
                  <MapPin className="w-4 h-4 text-rg-accent" />
                  <span>Delivery Destination</span>
                </p>
                {canViewFullAddress ? (
                  <>
                    <p className="text-rg-rosewood font-semibold">
                      {order.customer_name} · {order.customer_phone}
                    </p>
                    <p className="text-rg-muted-on-white">
                      {order.shipping_address}, {order.city}, {order.state} -{' '}
                      {order.pincode}
                    </p>
                  </>
                ) : (
                  <p className="text-rg-muted-on-white">
                    {order.customer_name} ({maskPhone(order.customer_phone)}) ·{' '}
                    {order.city}, {order.state} - {order.pincode}
                  </p>
                )}
              </div>

              {/* Items Ordered */}
              {items.length > 0 && (
                <div className="rounded-xl border border-rg-border p-4 space-y-3">
                  <p className="text-xs font-extrabold uppercase tracking-wide text-rg-rosewood">
                    Items Ordered ({items.length})
                  </p>
                  <div className="space-y-2.5">
                    {items.map((item, idx) => (
                      <div
                        key={`${item.product_id}-${idx}`}
                        className="flex items-center gap-3 text-xs sm:text-sm"
                      >
                        <div className="relative w-12 h-12 rounded-lg border border-rg-border/60 bg-white shrink-0 p-1">
                          <Image
                            src={item.image_url}
                            alt={item.name}
                            fill
                            sizes="48px"
                            className="object-contain"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-rg-rosewood truncate">
                            {item.name}
                          </p>
                          <p className="text-[11px] text-rg-muted-on-white">
                            Qty: {item.quantity} × {formatINR(item.price)}
                          </p>
                        </div>
                        <span className="font-bold text-rg-rosewood shrink-0">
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
                        <span>
                          Coupon{order.coupon_code ? ` (${order.coupon_code})` : ''}
                        </span>
                        <span>-{formatINR(order.coupon_discount)}</span>
                      </div>
                    )}
                    {order.prepaid_discount === 0 &&
                      order.coupon_discount === 0 &&
                      totalSavings > 0 && (
                        <div className="flex justify-between text-emerald-700 font-bold">
                          <span>Discount / Savings</span>
                          <span>-{formatINR(totalSavings)}</span>
                        </div>
                      )}
                    <div className="flex justify-between items-start gap-2 text-rg-muted-on-white">
                      <span className="inline-flex items-center gap-1.5">
                        <span>Shipping</span>
                        {deliveryFee === 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold uppercase">
                            FREE SHIPPING
                          </span>
                        )}
                      </span>
                      <span className="text-right">
                        {deliveryFee === 0 ? (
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
                              {formatINR(deliveryFee)}
                            </span>
                            <span className="block text-[11px] text-rg-muted-on-white">
                              Free on orders ₹{settings.free_shipping_limit} and above
                            </span>
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="flex justify-between font-extrabold text-base text-rg-accent pt-1.5 border-t border-rg-border/60">
                      <span>Total</span>
                      <span>{formatINR(totalPayable)}</span>
                    </div>
                  </div>
                </div>
              )}

              {earnedCoupon && <EarnedCouponCard coupon={earnedCoupon} />}
            </>
          )}

          <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              href="/my-orders"
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white text-sm font-bold"
            >
              <Package className="w-4 h-4" />
              <span>View My Orders</span>
            </Link>
            {order && (
              <a
                href={buildCustomerWhatsAppInvoiceHref(order)}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-rg-wa hover:bg-rg-wa-hover text-white text-sm font-bold"
              >
                <WhatsAppIcon className="w-4 h-4" />
                <span>Invoice on WhatsApp</span>
              </a>
            )}
            <Link
              href={`/track-order?order=${encodeURIComponent(orderNumber)}`}
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-rg-border bg-rg-tile hover:bg-rg-border text-rg-rosewood text-sm font-bold"
            >
              <Search className="w-4 h-4" />
              <span>Track Order</span>
            </Link>
            <Link
              href="/shop"
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-rg-border bg-white hover:bg-rg-tile text-rg-rosewood text-sm font-bold"
            >
              <PackageCheck className="w-4 h-4" />
              <span>Continue Shopping</span>
            </Link>
          </div>
        </div>
      </main>

      <TrustFooter settings={settings} />
    </div>
  );
}
