import crypto from 'crypto';
import {
  dispatchBackgroundTask,
  notifyOwnerForOrderOnce,
  recordOrderEvent,
} from '@/lib/notifications/owner';
import {
  deductStockAtomically,
  insertNormalizedOrderItems,
  recordCustomerOrderStats,
  upsertCustomerFromOrder,
  type CheckoutInput,
} from '@/lib/orders/server';
import { createOrderReceiptToken } from '@/lib/razorpay';
import { revalidateStorefrontPages } from '@/lib/revalidate-store';
import { createServiceRoleClient } from '@/lib/supabase/server';
import type { OrderItemSnapshot } from '@/types/store';

export interface PendingOnlineCheckoutPayload {
  razorpayOrderId: string;
  input: CheckoutInput;
  snapshots: OrderItemSnapshot[];
  totals: {
    subtotal: number;
    couponDiscount: number;
    prepaidDiscount: number;
    discountAmount: number;
    deliveryCharge: number;
    total: number;
    totalPaise: number;
  };
  couponId: string | null;
  couponCode: string;
  estimatedDeliveryDate: string;
  createdIp: string;
  exp: number;
}

function getCheckoutSigningSecret(): string {
  return (
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.RAZORPAY_KEY_SECRET?.trim() ||
    process.env.ADMIN_SESSION_SECRET?.trim() ||
    process.env.OWNER_PASSWORD?.trim() ||
    'dev-pending-checkout-secret'
  );
}

export function signPendingOnlineCheckoutToken(
  payload: Omit<PendingOnlineCheckoutPayload, 'exp'>
): string {
  const full: PendingOnlineCheckoutPayload = {
    ...payload,
    exp: Date.now() + 2 * 60 * 60 * 1000, // 2 hours
  };
  const bodyB64 = Buffer.from(JSON.stringify(full), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getCheckoutSigningSecret())
    .update(bodyB64)
    .digest('base64url');
  return `${bodyB64}.${sig}`;
}

export function verifyPendingOnlineCheckoutToken(
  token: string,
  expectedRazorpayOrderId: string
): PendingOnlineCheckoutPayload | null {
  const parts = (token || '').split('.');
  if (parts.length !== 2) return null;
  const [bodyB64, providedSig] = parts;
  if (!bodyB64 || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getCheckoutSigningSecret())
    .update(bodyB64)
    .digest('base64url');

  const a = Buffer.from(expectedSig, 'utf8');
  const b = Buffer.from(providedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(bodyB64, 'base64url').toString('utf8')
    ) as PendingOnlineCheckoutPayload;
    if (!parsed || typeof parsed !== 'object') return null;
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    if (parsed.razorpayOrderId !== expectedRazorpayOrderId) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Materialize a real order row ONLY AFTER Razorpay payment is verified.
 * Idempotent per razorpay_order_id across concurrent /api/checkout/verify and webhook calls.
 */
export async function finalizeVerifiedOnlineOrder(params: {
  service: NonNullable<ReturnType<typeof createServiceRoleClient>>;
  payload: PendingOnlineCheckoutPayload;
  razorpayPaymentId: string;
  razorpaySignature?: string;
  trigger: 'checkout_verify' | `webhook:${string}`;
}): Promise<
  | {
      ok: true;
      orderId: string;
      orderNumber: string;
      totalAmount: number;
      prepaidDiscount: number;
      receiptToken: string;
      createdNow: boolean;
    }
  | { ok: false; error: string }
> {
  const {
    service,
    payload,
    razorpayPaymentId,
    razorpaySignature = '',
    trigger,
  } = params;

  // 1) Check if already finalized by webhook or verify callback
  const { data: existingOrder } = await service
    .from('orders')
    .select('id, order_number, total_amount, prepaid_discount, payment_status')
    .eq('razorpay_order_id', payload.razorpayOrderId)
    .maybeSingle();

  if (existingOrder) {
    if (existingOrder.payment_status !== 'paid') {
      await service
        .from('orders')
        .update({
          payment_status: 'paid',
          order_status: 'confirmed',
          razorpay_payment_id: razorpayPaymentId,
          ...(razorpaySignature ? { razorpay_signature: razorpaySignature } : {}),
          updated_at: new Date().toISOString(),
        })
        .eq('id', existingOrder.id);
    }
    const { issuePostPurchaseCouponForOrder } = await import('@/lib/coupons/post-purchase');
    await issuePostPurchaseCouponForOrder(existingOrder.id);
    dispatchBackgroundTask(notifyOwnerForOrderOnce(existingOrder.id, { trigger }));
    return {
      ok: true,
      orderId: existingOrder.id,
      orderNumber: existingOrder.order_number,
      totalAmount: existingOrder.total_amount,
      prepaidDiscount: existingOrder.prepaid_discount,
      receiptToken: createOrderReceiptToken(existingOrder.order_number),
      createdNow: false,
    };
  }

  // 2) Upsert customer & insert confirmed paid order (CG-XXXXX assigned ONLY NOW!)
  const customerId = await upsertCustomerFromOrder({
    input: payload.input,
    orderTotal: payload.totals.total,
    incrementSpent: false,
  });

  const { data: insertedOrder, error: insertErr } = await service
    .from('orders')
    .insert({
      customer_id: customerId,
      user_id: payload.input.userId,
      customer_name: payload.input.name,
      customer_phone: payload.input.phone,
      customer_email: payload.input.email,
      house_street: payload.input.houseStreet,
      area_landmark: payload.input.areaLandmark,
      shipping_address: payload.input.address,
      pincode: payload.input.pincode,
      city: payload.input.city,
      state: payload.input.state,
      items: payload.snapshots,
      subtotal: payload.totals.subtotal,
      coupon_id: payload.couponId,
      coupon_code: payload.couponCode,
      coupon_discount: payload.totals.couponDiscount,
      prepaid_discount: payload.totals.prepaidDiscount,
      discount_amount: payload.totals.discountAmount,
      shipping_charge: payload.totals.deliveryCharge,
      delivery_charge: payload.totals.deliveryCharge,
      total_amount: payload.totals.total,
      total: payload.totals.total,
      payment_method: 'online',
      payment_status: 'paid',
      order_status: 'confirmed',
      razorpay_order_id: payload.razorpayOrderId,
      razorpay_payment_id: razorpayPaymentId,
      razorpay_signature: razorpaySignature,
      estimated_delivery_date: payload.estimatedDeliveryDate,
      stock_deducted: false,
      marketing_consent: payload.input.marketingConsent,
      consent_messages: payload.input.consentMessages,
      consent_at: payload.input.consentMessages ? new Date().toISOString() : null,
      created_ip: payload.createdIp,
    })
    .select('id, order_number, total_amount, prepaid_discount')
    .single();

  if (insertErr || !insertedOrder) {
    // Handle concurrent webhook vs verify insert race on unique razorpay_order_id if present
    const { data: raceOrder } = await service
      .from('orders')
      .select('id, order_number, total_amount, prepaid_discount')
      .eq('razorpay_order_id', payload.razorpayOrderId)
      .maybeSingle();
    if (raceOrder) {
      return {
        ok: true,
        orderId: raceOrder.id,
        orderNumber: raceOrder.order_number,
        totalAmount: raceOrder.total_amount,
        prepaidDiscount: raceOrder.prepaid_discount,
        receiptToken: createOrderReceiptToken(raceOrder.order_number),
        createdNow: false,
      };
    }
    return { ok: false, error: insertErr?.message || 'Unable to finalize paid order.' };
  }

  await insertNormalizedOrderItems(
    service,
    insertedOrder.id,
    payload.snapshots,
    'online'
  );

  await recordOrderEvent(
    service,
    insertedOrder.id,
    'placed',
    `Online order ${insertedOrder.order_number} placed after verified Razorpay payment`
  );
  await recordOrderEvent(
    service,
    insertedOrder.id,
    'payment_paid',
    `Verified via ${trigger} (${razorpayPaymentId})`
  );

  const stockRes = await deductStockAtomically(
    service,
    insertedOrder.id,
    payload.snapshots
  );
  if (!stockRes.ok) {
    await recordOrderEvent(
      service,
      insertedOrder.id,
      'stock_warning',
      stockRes.error
    );
  }

  await recordCustomerOrderStats(
    service,
    customerId,
    insertedOrder.total_amount
  );

  const {
    issuePostPurchaseCouponForOrder,
    markCouponUsedAtomically,
  } = await import('@/lib/coupons/post-purchase');

  if (payload.couponId) {
    await markCouponUsedAtomically(service, payload.couponId, insertedOrder.id);
  }
  await issuePostPurchaseCouponForOrder(insertedOrder.id);

  // Clean up optional pending_online_checkouts row
  try {
    await service
      .from('pending_online_checkouts')
      .delete()
      .eq('razorpay_order_id', payload.razorpayOrderId);
  } catch {
    // Non-fatal
  }

  revalidateStorefrontPages(payload.snapshots.map((i) => i.product_id));

  dispatchBackgroundTask(notifyOwnerForOrderOnce(insertedOrder.id, { trigger }));

  return {
    ok: true,
    orderId: insertedOrder.id,
    orderNumber: insertedOrder.order_number,
    totalAmount: insertedOrder.total_amount,
    prepaidDiscount: insertedOrder.prepaid_discount,
    receiptToken: createOrderReceiptToken(insertedOrder.order_number),
    createdNow: true,
  };
}
