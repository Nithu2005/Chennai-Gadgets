import crypto from 'crypto';
import { formatISTDateTime } from '@/lib/email';
import {
  formatCouponMessageText,
  normalizeIndianE164Phone,
  sendSms,
  sendWhatsApp,
  type CouponMessageVariables,
} from '@/lib/messaging/providers';
import { dispatchBackgroundTask, recordOrderEvent } from '@/lib/notifications/owner';
import {
  calculateCouponDiscount,
  DEFAULT_STORE_SETTINGS,
  isOnlinePaymentMethod,
} from '@/lib/pricing';
import { SITE_CONFIG } from '@/lib/siteConfig';
import { createServiceRoleClient } from '@/lib/supabase/server';
import type {
  Coupon,
  MessageLogRecord,
  OrderRecord,
  PostPurchaseCouponSettings,
  StoreSettings,
} from '@/types/store';

// Unambiguous alphabet: excludes 0, O, 1, I, L
const COUPON_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const MESSAGE_RETRY_DELAYS_MS = [60_000, 300_000, 900_000]; // 1, 5, 15 minutes
const DAILY_MESSAGE_LIMIT_PER_PHONE = 5;

export function generateCouponCodeCandidate(): string {
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += COUPON_ALPHABET[crypto.randomInt(0, COUPON_ALPHABET.length)];
  }
  return `CG-${suffix}`;
}

export function formatShortDateIST(iso: string | null | undefined): string {
  if (!iso) return 'No expiry';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function getEffectiveCouponSettings(
  settings?: Partial<StoreSettings> | null
): PostPurchaseCouponSettings {
  return {
    ...DEFAULT_STORE_SETTINGS.post_purchase_coupon_settings!,
    ...(settings?.post_purchase_coupon_settings ?? {}),
  };
}

export async function generateUniqueCouponCode(
  service: NonNullable<ReturnType<typeof createServiceRoleClient>>
): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = generateCouponCodeCandidate();
    const { data } = await service
      .from('coupons')
      .select('id')
      .eq('code', candidate)
      .maybeSingle();
    if (!data) return candidate;
  }
  return generateCouponCodeCandidate();
}

export interface CouponValidationResult {
  ok: boolean;
  coupon?: Coupon;
  discount?: number;
  error?: string;
  notice?: string;
}

/**
 * Shared server-side validator for manual and phone-locked post-purchase coupons.
 */
export async function validateCouponForCheckout(params: {
  service: NonNullable<ReturnType<typeof createServiceRoleClient>>;
  code: string;
  phone?: string | null;
  requirePhoneMatch?: boolean;
  productSubtotal: number;
  isOnlinePayment: boolean;
  settings: StoreSettings;
}): Promise<CouponValidationResult> {
  const {
    service,
    code,
    phone,
    requirePhoneMatch = false,
    productSubtotal,
    isOnlinePayment,
    settings,
  } = params;

  const cleanCode = (code || '').trim().toUpperCase();
  if (!cleanCode) {
    return { ok: false, error: 'Enter a coupon code.' };
  }

  const { data: row, error } = await service
    .from('coupons')
    .select('*')
    .ilike('code', cleanCode)
    .maybeSingle();

  if (error || !row) {
    return { ok: false, error: 'Invalid or expired coupon code.' };
  }

  const coupon = row as Coupon;
  const status = coupon.status || (coupon.is_active ? 'active' : 'voided');

  if (status === 'voided') {
    return { ok: false, error: 'This coupon has been voided and is no longer valid.' };
  }
  if (
    status === 'used' ||
    (coupon.usage_limit !== null &&
      coupon.usage_limit !== undefined &&
      (coupon.used_count ?? 0) >= coupon.usage_limit)
  ) {
    return { ok: false, error: 'This coupon has already been used.' };
  }
  if (status === 'reserved') {
    return {
      ok: false,
      error: 'This coupon is currently reserved for a pending checkout.',
    };
  }
  if (
    status === 'scheduled' ||
    (coupon.valid_from && new Date(coupon.valid_from).getTime() > Date.now())
  ) {
    return {
      ok: false,
      error: 'This coupon activates after your previous order is delivered.',
    };
  }
  if (!coupon.is_active) {
    return { ok: false, error: 'This coupon is currently disabled.' };
  }
  if (
    status === 'expired' ||
    (coupon.expires_at && new Date(coupon.expires_at).getTime() < Date.now())
  ) {
    return {
      ok: false,
      error: coupon.expires_at
        ? `This coupon expired on ${formatShortDateIST(coupon.expires_at)}.`
        : 'This coupon has expired.',
    };
  }

  // Phone-lock verification
  const lockedDigits = (coupon.customer_phone || '').replace(/\D/g, '').slice(-10);
  const enteredDigits = (phone || '').replace(/\D/g, '').slice(-10);
  let phoneNotice: string | undefined;

  if (lockedDigits) {
    if (enteredDigits) {
      if (enteredDigits !== lockedDigits) {
        return {
          ok: false,
          error: 'This coupon is for a different mobile number.',
        };
      }
    } else if (requirePhoneMatch) {
      return {
        ok: false,
        error: 'Enter the mobile number linked to this coupon.',
      };
    } else {
      phoneNotice = `Valid till ${formatShortDateIST(coupon.expires_at)} · Locked to mobile ending ${lockedDigits.slice(-4)}`;
    }
  }

  const minOrder = Math.max(0, Number(coupon.min_order) || 0);
  if (productSubtotal < minOrder) {
    const diff = Math.max(1, Math.ceil(minOrder - productSubtotal));
    return {
      ok: false,
      error: `Add ₹${diff.toLocaleString('en-IN')} more to use this coupon.`,
    };
  }

  const couponCfg = getEffectiveCouponSettings(settings);
  if (isOnlinePayment && !couponCfg.combine_with_prepaid) {
    return {
      ok: false,
      error:
        'This coupon cannot be combined with the online prepaid discount. Choose Cash on Delivery to apply it.',
    };
  }

  const discount = calculateCouponDiscount(productSubtotal, coupon);
  if (discount <= 0) {
    return {
      ok: false,
      error: `Add ₹${Math.max(1, Math.ceil(minOrder - productSubtotal)).toLocaleString('en-IN')} more to use this coupon.`,
    };
  }

  return {
    ok: true,
    coupon,
    discount,
    notice:
      phoneNotice ||
      (coupon.expires_at
        ? `Valid till ${formatShortDateIST(coupon.expires_at)}`
        : undefined),
  };
}

/**
 * Reserve a single-use coupon atomically for a newly initialized online payment order.
 */
export async function reserveCouponAtomically(
  service: NonNullable<ReturnType<typeof createServiceRoleClient>>,
  coupon: Coupon,
  orderId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const isSingleUse =
    coupon.usage_limit === null || coupon.usage_limit === undefined
      ? Boolean(coupon.source_order_id)
      : coupon.usage_limit <= 1;

  if (isSingleUse) {
    const { data: reserved } = await service
      .from('coupons')
      .update({
        status: 'reserved',
        reserved_order_id: orderId,
        reserved_at: new Date().toISOString(),
      })
      .eq('id', coupon.id)
      .eq('is_active', true)
      .in('status', ['active'])
      .select('id')
      .maybeSingle();

    if (!reserved) {
      return {
        ok: false,
        error: 'This coupon was just used or reserved in another order.',
      };
    }
    return { ok: true };
  }

  return { ok: true };
}

/**
 * Mark a coupon used atomically after COD placement or verified Razorpay payment.
 */
export async function markCouponUsedAtomically(
  service: NonNullable<ReturnType<typeof createServiceRoleClient>>,
  couponId: string,
  orderId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data: couponRow } = await service
    .from('coupons')
    .select('*')
    .eq('id', couponId)
    .maybeSingle();

  if (!couponRow) return { ok: false, error: 'Coupon not found.' };
  const c = couponRow as Coupon;

  if (c.used_order_id === orderId && c.status === 'used') {
    return { ok: true };
  }

  const limit = c.usage_limit ?? (c.source_order_id ? 1 : null);
  const nextCount = (c.used_count ?? 0) + 1;
  const exhausted = limit !== null && nextCount >= limit;

  const query = service
    .from('coupons')
    .update({
      status: exhausted ? 'used' : 'active',
      is_active: !exhausted,
      used_order_id: orderId,
      used_at: new Date().toISOString(),
      used_count: nextCount,
      reserved_order_id: null,
      reserved_at: null,
    })
    .eq('id', couponId)
    .in('status', ['active', 'reserved']);

  const { data: updated } = await query.select('id').maybeSingle();
  if (!updated) {
    return { ok: false, error: 'This coupon could not be applied (already used).' };
  }

  await recordOrderEvent(
    service,
    orderId,
    'coupon_used',
    `Coupon ${c.code} applied & marked used`
  );
  return { ok: true };
}

/**
 * Release a reserved or used coupon back to active when payment fails or an order is cancelled.
 */
export async function releaseCouponForOrder(
  service: NonNullable<ReturnType<typeof createServiceRoleClient>>,
  orderId: string,
  reason = 'Payment failed or order cancelled'
) {
  try {
    const { data: reservedRows } = await service
      .from('coupons')
      .select('id, code, used_count')
      .or(`reserved_order_id.eq.${orderId},used_order_id.eq.${orderId}`);

    for (const row of reservedRows ?? []) {
      const nextCount = Math.max(0, Number(row.used_count ?? 1) - 1);
      await service
        .from('coupons')
        .update({
          status: 'active',
          is_active: true,
          reserved_order_id: null,
          reserved_at: null,
          used_order_id: null,
          used_at: null,
          used_count: nextCount,
        })
        .eq('id', row.id);

      await recordOrderEvent(
        service,
        orderId,
        'coupon_released',
        `Coupon ${row.code} released (${reason})`
      );
    }
  } catch {
    // Non-fatal cleanup
  }
}

/**
 * Automatically void any post-purchase coupon earned by a cancelled/refunded/failed order.
 */
export async function voidEarnedCouponForOrder(
  service: NonNullable<ReturnType<typeof createServiceRoleClient>>,
  orderId: string,
  reason = 'Order cancelled or refunded'
) {
  try {
    const { data: earned } = await service
      .from('coupons')
      .select('id, code, status')
      .eq('source_order_id', orderId)
      .neq('status', 'voided');

    for (const c of earned ?? []) {
      await service
        .from('coupons')
        .update({
          status: 'voided',
          is_active: false,
        })
        .eq('id', c.id);

      await recordOrderEvent(
        service,
        orderId,
        'coupon_voided',
        `Earned coupon ${c.code} voided (${reason})`
      );
    }
  } catch {
    // Non-fatal cleanup
  }
}

/**
 * Activate scheduled post-purchase coupon once order is delivered (if configured as after_delivery).
 */
export async function activateScheduledCouponForOrder(
  service: NonNullable<ReturnType<typeof createServiceRoleClient>>,
  orderId: string,
  validityDays = 30
) {
  try {
    const now = new Date();
    const expires = new Date(now.getTime() + validityDays * 86_400_000);
    const { data: activated } = await service
      .from('coupons')
      .update({
        status: 'active',
        is_active: true,
        valid_from: now.toISOString(),
        expires_at: expires.toISOString(),
      })
      .eq('source_order_id', orderId)
      .eq('status', 'scheduled')
      .select('id, code');

    for (const c of activated ?? []) {
      await recordOrderEvent(
        service,
        orderId,
        'coupon_activated',
        `Earned coupon ${c.code} activated upon delivery`
      );
    }
  } catch {
    // Non-fatal
  }
}

function buildCouponMessageVariables(
  coupon: Coupon,
  order: Pick<OrderRecord, 'order_number' | 'customer_name'>
): CouponMessageVariables {
  const valueDisplay =
    coupon.discount_type === 'percent'
      ? `${coupon.discount_value}%`
      : String(coupon.discount_value);

  return {
    name: order.customer_name || 'Customer',
    orderNumber: order.order_number,
    couponCode: coupon.code,
    couponValue: valueDisplay,
    minOrder: String(coupon.min_order ?? 500),
    validTill: formatShortDateIST(coupon.expires_at),
    shopLink: `${SITE_CONFIG.siteUrl}/shop`,
  };
}

async function checkDailyPhoneMessageRateLimit(
  service: NonNullable<ReturnType<typeof createServiceRoleClient>>,
  toPhone: string
): Promise<boolean> {
  try {
    const sinceIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { count } = await service
      .from('message_logs')
      .select('id', { count: 'exact', head: true })
      .eq('to_phone', toPhone)
      .in('status', ['sent', 'delivered'])
      .gte('created_at', sinceIso);
    return (count ?? 0) < DAILY_MESSAGE_LIMIT_PER_PHONE;
  } catch {
    return true;
  }
}

async function sendChannelWithRetryLog(params: {
  service: NonNullable<ReturnType<typeof createServiceRoleClient>>;
  orderId: string | null;
  couponId: string | null;
  channel: 'whatsapp' | 'sms';
  toE164: string;
  vars: CouponMessageVariables;
  messageText: string;
}): Promise<{ ok: boolean; skipped?: boolean; logId?: string }> {
  const { service, orderId, couponId, channel, toE164, vars, messageText } = params;

  const { data: logRow } = await service
    .from('message_logs')
    .insert({
      order_id: orderId,
      coupon_id: couponId,
      channel,
      to_phone: toE164,
      template: messageText,
      status: 'queued',
      attempts: 1,
      payload: vars,
    })
    .select('id')
    .maybeSingle();

  const logId = logRow?.id as string | undefined;

  const result =
    channel === 'whatsapp'
      ? await sendWhatsApp({ toE164, vars })
      : await sendSms({ toE164, vars, messageText });

  if (result.skipped) {
    if (logId) {
      await service
        .from('message_logs')
        .update({
          status: 'skipped',
          error: result.error || 'channel not configured',
          updated_at: new Date().toISOString(),
        })
        .eq('id', logId);
    }
    return { ok: false, skipped: true, logId };
  }

  if (result.ok) {
    if (logId) {
      await service
        .from('message_logs')
        .update({
          status: 'sent',
          provider_message_id: result.providerMessageId || '',
          error: '',
          updated_at: new Date().toISOString(),
        })
        .eq('id', logId);
    }
    if (orderId) {
      await recordOrderEvent(
        service,
        orderId,
        'coupon_message_sent',
        `${channel.toUpperCase()} coupon message sent to ${toE164}`
      );
    }
    return { ok: true, logId };
  }

  // Schedule 3 retries with backoff (1, 5, 15 min) stored on message_logs
  const nextRetryAt = new Date(Date.now() + MESSAGE_RETRY_DELAYS_MS[0]).toISOString();
  if (logId) {
    await service
      .from('message_logs')
      .update({
        status: 'failed',
        error: result.error || 'Delivery failed',
        next_retry_at: nextRetryAt,
        updated_at: new Date().toISOString(),
      })
      .eq('id', logId);
  }
  if (orderId) {
    await recordOrderEvent(
      service,
      orderId,
      'coupon_message_failed',
      `${channel.toUpperCase()} delivery failed (${result.error || 'error'})`
    );
  }
  return { ok: false, logId };
}

/**
 * Send coupon WhatsApp & SMS fallback respecting consent, opt-out & daily rate limits.
 * Never throws into checkout.
 */
export async function dispatchCouponMessagesForOrder(params: {
  orderId: string;
  coupon: Coupon;
  order: Pick<
    OrderRecord,
    'order_number' | 'customer_name' | 'customer_phone' | 'consent_messages' | 'marketing_consent'
  >;
  settings?: Partial<StoreSettings> | null;
  forceBypassConsentForAdminResend?: boolean;
}) {
  const service = createServiceRoleClient();
  if (!service) return { sent: false, reason: 'service_unavailable' };

  const cfg = getEffectiveCouponSettings(params.settings);
  const hasConsent = Boolean(params.order.consent_messages);
  if (!hasConsent && !params.forceBypassConsentForAdminResend) {
    return { sent: false, reason: 'no_consent' };
  }

  const cleanTen = (params.order.customer_phone || '').replace(/\D/g, '').slice(-10);
  const { data: cust } = await service
    .from('customers')
    .select('opted_out')
    .eq('phone', cleanTen)
    .maybeSingle();

  if (cust?.opted_out) {
    return { sent: false, reason: 'opted_out' };
  }

  const toE164 = normalizeIndianE164Phone(params.order.customer_phone);
  if (!toE164) {
    return { sent: false, reason: 'invalid_phone' };
  }

  const withinLimit = await checkDailyPhoneMessageRateLimit(service, toE164);
  if (!withinLimit) {
    return { sent: false, reason: 'daily_rate_limit' };
  }

  const vars = buildCouponMessageVariables(params.coupon, params.order);
  const messageText = formatCouponMessageText(cfg.message_template, vars);

  let whatsappDelivered = false;
  if (cfg.whatsapp_enabled) {
    const wa = await sendChannelWithRetryLog({
      service,
      orderId: params.orderId,
      couponId: params.coupon.id,
      channel: 'whatsapp',
      toE164,
      vars,
      messageText,
    });
    whatsappDelivered = wa.ok;
  }

  // Fallback to SMS if WhatsApp is off, skipped, or failed
  if (!whatsappDelivered && cfg.sms_enabled) {
    const sms = await sendChannelWithRetryLog({
      service,
      orderId: params.orderId,
      couponId: params.coupon.id,
      channel: 'sms',
      toE164,
      vars,
      messageText,
    });
    return { sent: sms.ok, channel: 'sms' as const };
  }

  return { sent: whatsappDelivered, channel: 'whatsapp' as const };
}

/**
 * Issue a post-purchase coupon ONCE per qualifying order (>= ₹500 product subtotal after discounts, before shipping)
 * and trigger background WhatsApp/SMS delivery when consented.
 */
export async function issuePostPurchaseCouponForOrder(
  orderId: string,
  options?: { awaitMessaging?: boolean }
): Promise<{ issued: boolean; coupon: Coupon | null; reason?: string }> {
  const service = createServiceRoleClient();
  if (!service || !orderId) {
    return { issued: false, coupon: null, reason: 'unavailable' };
  }

  const { data: orderRow } = await service
    .from('orders')
    .select('*')
    .eq('id', orderId)
    .maybeSingle();

  if (!orderRow) return { issued: false, coupon: null, reason: 'order_not_found' };
  const order = orderRow as OrderRecord;

  // Return existing coupon idempotently if already issued for this order
  const { data: existingCoupon } = await service
    .from('coupons')
    .select('*')
    .eq('source_order_id', order.id)
    .maybeSingle();

  if (existingCoupon) {
    return {
      issued: false,
      coupon: existingCoupon as Coupon,
      reason: 'already_issued',
    };
  }

  const { data: settingsRow } = await service
    .from('store_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle();
  const cfg = getEffectiveCouponSettings(settingsRow as StoreSettings | null);

  if (!cfg.enabled) {
    return { issued: false, coupon: null, reason: 'disabled' };
  }

  // Only issue when payment is verified for online, or placed (non-cancelled/non-failed) for COD
  if (isOnlinePaymentMethod(order.payment_method)) {
    if (order.payment_status !== 'paid') {
      return { issued: false, coupon: null, reason: 'payment_not_paid' };
    }
  } else if (
    order.order_status === 'cancelled' ||
    order.payment_status === 'failed'
  ) {
    return { issued: false, coupon: null, reason: 'order_invalid' };
  }

  const totalDiscounts =
    order.discount_amount ||
    (order.prepaid_discount || 0) + (order.coupon_discount || 0);
  const qualifyingSubtotal = Math.max(0, (order.subtotal || 0) - totalDiscounts);

  if (qualifyingSubtotal < (cfg.threshold ?? 500)) {
    return { issued: false, coupon: null, reason: 'below_threshold' };
  }

  const code = await generateUniqueCouponCode(service);
  const now = new Date();
  const validDays = Math.max(1, Math.round(cfg.validity_days || 30));
  const activateImmediately =
    cfg.activation_timing !== 'after_delivery' ||
    order.order_status === 'delivered';

  const expiresAt = activateImmediately
    ? new Date(now.getTime() + validDays * 86_400_000).toISOString()
    : null;

  const { data: inserted, error: insErr } = await service
    .from('coupons')
    .insert({
      code,
      source_order_id: order.id,
      customer_phone: order.customer_phone.replace(/\D/g, '').slice(-10),
      customer_name: order.customer_name,
      discount_type: cfg.discount_type === 'percent' ? 'percent' : 'flat',
      discount_value: Math.max(1, Math.round(cfg.discount_value || 50)),
      max_discount:
        cfg.max_discount !== null && cfg.max_discount > 0
          ? Math.round(cfg.max_discount)
          : null,
      min_order: Math.max(0, Math.round(cfg.min_order ?? 500)),
      status: activateImmediately ? 'active' : 'scheduled',
      is_active: activateImmediately,
      valid_from: activateImmediately ? now.toISOString() : null,
      expires_at: expiresAt,
      usage_limit: 1,
      used_count: 0,
      created_by: 'auto',
    })
    .select('*')
    .maybeSingle();

  if (insErr || !inserted) {
    // Handle concurrent webhook race where unique source_order_id won cleanly
    const { data: raceRow } = await service
      .from('coupons')
      .select('*')
      .eq('source_order_id', order.id)
      .maybeSingle();
    return {
      issued: false,
      coupon: (raceRow as Coupon | null) ?? null,
      reason: insErr?.message || 'already_issued',
    };
  }

  const coupon = inserted as Coupon;

  await recordOrderEvent(
    service,
    order.id,
    'coupon_issued',
    `Earned coupon ${coupon.code} (₹${coupon.discount_value}${
      coupon.discount_type === 'percent' ? '%' : ''
    } off, min ₹${coupon.min_order})`
  );

  // Fire messaging in background so checkout never waits or fails
  const msgPromise = dispatchCouponMessagesForOrder({
    orderId: order.id,
    coupon,
    order,
    settings: settingsRow as StoreSettings | null,
  });

  if (options?.awaitMessaging) {
    await msgPromise;
  } else {
    dispatchBackgroundTask(msgPromise);
  }

  return { issued: true, coupon };
}

/**
 * Process due failed message retries (max 3 attempts at 1, 5, 15 minute intervals),
 * and automatically fall back to SMS if WhatsApp fails permanently.
 */
export async function processDueMessageRetries() {
  const service = createServiceRoleClient();
  if (!service) return { processed: 0 };

  const nowIso = new Date().toISOString();
  const { data: rows } = await service
    .from('message_logs')
    .select('*')
    .eq('status', 'failed')
    .lt('attempts', 3)
    .not('next_retry_at', 'is', null)
    .lte('next_retry_at', nowIso)
    .limit(20);

  let processed = 0;
  for (const row of (rows ?? []) as (MessageLogRecord & { payload?: CouponMessageVariables })[]) {
    const nextAttempt = (row.attempts ?? 1) + 1;
    const vars = (row.payload ?? {
      name: 'Customer',
      orderNumber: '',
      couponCode: '',
      couponValue: '50',
      minOrder: '500',
      validTill: '',
      shopLink: `${SITE_CONFIG.siteUrl}/shop`,
    }) as CouponMessageVariables;

    const result =
      row.channel === 'whatsapp'
        ? await sendWhatsApp({ toE164: row.to_phone, vars })
        : await sendSms({
            toE164: row.to_phone,
            vars,
            messageText: row.template,
          });

    if (result.ok) {
      await service
        .from('message_logs')
        .update({
          status: 'sent',
          provider_message_id: result.providerMessageId || '',
          error: '',
          attempts: nextAttempt,
          next_retry_at: null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', row.id);
    } else {
      const delayMs =
        MESSAGE_RETRY_DELAYS_MS[Math.min(nextAttempt - 1, MESSAGE_RETRY_DELAYS_MS.length - 1)];
      const exhausted = nextAttempt >= 3;
      await service
        .from('message_logs')
        .update({
          status: 'failed',
          error: result.error || 'Retry failed',
          attempts: nextAttempt,
          next_retry_at: exhausted ? null : new Date(Date.now() + delayMs).toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', row.id);

      // WhatsApp exhausted after 3 retries -> fallback to SMS automatically
      if (exhausted && row.channel === 'whatsapp' && row.order_id && row.coupon_id) {
        await sendChannelWithRetryLog({
          service,
          orderId: row.order_id,
          couponId: row.coupon_id,
          channel: 'sms',
          toE164: row.to_phone,
          vars,
          messageText: row.template,
        });
      }
    }
    processed += 1;
  }

  return { processed };
}

/**
 * Helper to fetch earned coupon + message delivery logs for confirmation/tracking/admin views.
 */
export async function fetchOrderCouponSummary(
  service: NonNullable<ReturnType<typeof createServiceRoleClient>>,
  orderId: string
): Promise<{
  earnedCoupon: Coupon | null;
  messageLogs: MessageLogRecord[];
}> {
  try {
    const { data: earnedCoupon } = await service
      .from('coupons')
      .select('*')
      .eq('source_order_id', orderId)
      .maybeSingle();

    if (!earnedCoupon) {
      return { earnedCoupon: null, messageLogs: [] };
    }

    const { data: logs } = await service
      .from('message_logs')
      .select('*')
      .eq('coupon_id', earnedCoupon.id)
      .order('created_at', { ascending: false });

    return {
      earnedCoupon: earnedCoupon as Coupon,
      messageLogs: (logs ?? []) as MessageLogRecord[],
    };
  } catch {
    return { earnedCoupon: null, messageLogs: [] };
  }
}

export { formatISTDateTime };
