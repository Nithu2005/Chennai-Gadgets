import Image from 'next/image';
import { cookies } from 'next/headers';
import { CheckCircle2, MapPin, Truck } from 'lucide-react';
import { EarnedCouponCard } from '@/components/EarnedCouponCard';
import { OrderInvoiceActions } from '@/components/OrderInvoiceActions';
import { StoreHeader } from '@/components/StoreHeader';
import { TrustFooter } from '@/components/TrustFooter';
import { getAuthenticatedOwner } from '@/lib/auth/owner';
import { fetchOrderCouponSummary } from '@/lib/coupons/post-purchase';
import { formatINR } from '@/lib/format';
import {
  isOnlinePaymentMethod,
  normalizeOrderStatus,
  ORDER_STATUS_LABELS,
} from '@/lib/pricing';
import { verifyOrderReceiptToken } from '@/lib/razorpay';
import { SITE_CONFIG } from '@/lib/siteConfig';
import { fetchStoreSettings } from '@/lib/store-data';
import { createServiceRoleClient } from '@/lib/supabase/server';
import type { OrderItemSnapshot } from '@/types/store';

function maskPhone(phone: string): string {
  if (!phone || phone.length < 4) return '******';
  return `${phone.slice(0, 2)}******${phone.slice(-2)}`;
}

function formatInvoiceIST(iso: string): string {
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
    <div className="min-h-screen flex flex-col bg-rg-blush text-rg-rosewood print:bg-white">
      <div className="print:hidden">
        <StoreHeader announcements={settings.announcements} />
      </div>

      <main className="flex-1 max-w-2xl w-full mx-auto px-3 py-5 sm:px-6 sm:py-10 print:p-0 print:max-w-none">
        <div className="rounded-2xl border border-emerald-200 bg-white p-4 sm:p-7 space-y-4 sm:space-y-5 shadow-xs print:border print:border-gray-300 print:shadow-none">
          <div className="text-center space-y-2.5 print:hidden">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8 sm:w-9 sm:h-9" />
            </div>
            <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-rg-rosewood">
              {order?.payment_status === 'failed'
                ? 'Payment Incomplete'
                : 'Order Confirmed!'}
            </h1>
            <p className="text-xs sm:text-sm text-rg-muted-on-white leading-relaxed">
              Thank you{order?.customer_name ? `, ${order.customer_name}` : ''}! Your
              invoice for order{' '}
              <span className="font-mono font-extrabold text-rg-rosewood">
                {orderNumber}
              </span>{' '}
              has been generated below.
            </p>
          </div>

          {/* Printable Retail Invoice Bill Header */}
          {order && (() => {
            const tenDigitPhone = order.customer_phone.replace(/\D/g, '').slice(-10);
            const displayPhone = canViewFullAddress
              ? tenDigitPhone
              : maskPhone(order.customer_phone);
            return (
              <div className="space-y-3">
                <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800 flex flex-wrap items-center justify-between gap-1.5 print:hidden">
                  <span className="leading-snug">
                    {`✓ Invoice Bill Generated for +91 ${displayPhone}`}
                  </span>
                  <span className="text-[11px] text-emerald-700 font-semibold">
                    Save or Print below
                  </span>
                </div>

                <div className="rounded-xl border border-rg-border bg-rg-blush/35 p-3.5 sm:p-4 space-y-3 text-xs">
                  <div className="flex items-start gap-3">
                    <div className="relative w-12 h-12 rounded-full bg-white border border-rg-border shrink-0 overflow-hidden p-0.5">
                      <Image
                        src={SITE_CONFIG.logo.icon192}
                        alt={`${SITE_CONFIG.name} logo`}
                        fill
                        sizes="48px"
                        className="object-contain rounded-full"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <p className="font-heading text-sm sm:text-base font-extrabold text-rg-rosewood leading-tight">
                          {SITE_CONFIG.name}
                        </p>
                        <span className="px-2 py-0.5 rounded-full bg-rg-tile border border-rg-border text-[10px] font-extrabold uppercase tracking-wider text-rg-accent">
                          Order Invoice
                        </span>
                      </div>
                      <p className="text-[11px] text-rg-muted-on-white leading-snug mt-1">
                        {SITE_CONFIG.address} · Ph: {SITE_CONFIG.phoneDisplay}
                      </p>
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-rg-border/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-extrabold text-rg-rosewood">
                      Invoice #{order.order_number}
                    </span>
                    <span className="text-[11px] font-medium text-rg-muted-on-white">
                      {formatInvoiceIST(order.created_at)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })()}

          {order && (
            <>
              <div className="rounded-xl bg-rg-blush/60 border border-rg-border p-3.5 sm:p-4 text-xs sm:text-sm space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-rg-muted-on-white shrink-0">Payment Summary</span>
                  <span
                    className={`font-extrabold text-right leading-snug ${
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

                <div className="flex items-center justify-between gap-3">
                  <span className="text-rg-muted-on-white shrink-0">Order Status</span>
                  <span className="font-bold text-rg-rosewood text-right">{statusLabel}</span>
                </div>

                {order.estimated_delivery_date && (
                  <div className="flex items-start justify-between gap-3">
                    <span className="inline-flex items-center gap-1 text-rg-muted-on-white shrink-0">
                      <Truck className="w-3.5 h-3.5 shrink-0" />
                      <span>Estimated Delivery</span>
                    </span>
                    <span className="font-bold text-emerald-700 text-right leading-snug">
                      {order.estimated_delivery_date}
                    </span>
                  </div>
                )}

                {order.tracking_number && (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-rg-muted-on-white shrink-0">Tracking ID</span>
                    <span className="font-mono font-bold text-rg-rosewood text-right break-all">
                      {order.tracking_number}
                    </span>
                  </div>
                )}
              </div>

              {/* Delivery Address */}
              <div className="rounded-xl border border-rg-border p-3.5 sm:p-4 text-xs sm:text-sm space-y-1">
                <p className="inline-flex items-center gap-1.5 font-bold text-rg-rosewood">
                  <MapPin className="w-4 h-4 text-rg-accent shrink-0" />
                  <span>Delivery Destination</span>
                </p>
                {canViewFullAddress ? (
                  <>
                    <p className="text-rg-rosewood font-semibold">
                      {order.customer_name} · +91 {order.customer_phone.replace(/\D/g, '').slice(-10)}
                    </p>
                    <p className="text-rg-muted-on-white leading-relaxed">
                      {order.shipping_address}, {order.city}, {order.state} -{' '}
                      {order.pincode}
                    </p>
                  </>
                ) : (
                  <p className="text-rg-muted-on-white leading-relaxed">
                    {order.customer_name} ({maskPhone(order.customer_phone)}) ·{' '}
                    {order.city}, {order.state} - {order.pincode}
                  </p>
                )}
              </div>

              {/* Items Ordered */}
              {items.length > 0 && (
                <div className="rounded-xl border border-rg-border p-3.5 sm:p-4 space-y-3">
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
                          <p className="font-bold text-rg-rosewood line-clamp-2 leading-snug">
                            {item.name}
                          </p>
                          <p className="text-[11px] text-rg-muted-on-white mt-0.5">
                            Qty: {item.quantity} × {formatINR(item.price)}
                          </p>
                        </div>
                        <span className="font-bold text-rg-rosewood shrink-0 tabular-nums">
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

          <OrderInvoiceActions orderNumber={orderNumber} order={order} />
        </div>
      </main>

      <div className="print:hidden">
        <TrustFooter settings={settings} />
      </div>
    </div>
  );
}
