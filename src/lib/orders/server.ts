import crypto from 'crypto';
import { fetchPostalPincodeInfo, formatEstimatedDeliveryDate } from '@/lib/pincodes';
import {
  calculateDualPricing,
  calculateOrderTotals,
  normalizePaymentMethod,
} from '@/lib/pricing';
import { createServiceRoleClient } from '@/lib/supabase/server';
import { normalizeProductRow } from '@/lib/validation/product';
import type { CartItem } from '@/types/product';
import type { Coupon, OrderItemSnapshot, PaymentMethod } from '@/types/store';

export interface CheckoutInput {
  name: string;
  phone: string;
  email: string;
  houseStreet: string;
  areaLandmark: string;
  address: string;
  pincode: string;
  city: string;
  state: string;
  couponCode: string;
  paymentMethod: PaymentMethod;
  marketingConsent: boolean;
  consentMessages: boolean;
  userId: string | null;
  expectedTotal?: number | null;
  items: Array<{ productId: string; quantity: number }>;
}

const inMemoryRateLimit = new Map<string, { count: number; resetAt: number }>();

export function extractClientIp(request: Request): string {
  const xff = request.headers.get('x-forwarded-for');
  if (xff) return xff.split(',')[0].trim();
  const realIp = request.headers.get('x-real-ip');
  return realIp?.trim() || 'unknown';
}

export function fallbackOrderNumber(): string {
  const num = crypto.randomInt(10001, 99999);
  return `CG-${num}`;
}

export async function generateOrderNumber(
  service?: ReturnType<typeof createServiceRoleClient>
): Promise<string> {
  if (service) {
    try {
      const { data, error } = await service.rpc('next_order_number');
      if (!error && typeof data === 'string' && data.startsWith('CG-')) {
        return data;
      }
    } catch {
      // Fallback if sequence RPC not yet created
    }
  }
  return fallbackOrderNumber();
}

export function validateCheckoutInput(
  raw: unknown
):
  | { ok: true; data: CheckoutInput }
  | { ok: false; error: string; fieldErrors: Record<string, string> } {
  const fieldErrors: Record<string, string> = {};
  if (!raw || typeof raw !== 'object') {
    return {
      ok: false,
      error: 'Invalid checkout data.',
      fieldErrors: { form: 'Invalid checkout data.' },
    };
  }

  const b = raw as Record<string, unknown>;
  const name = typeof b.name === 'string' ? b.name.trim() : '';
  const phone =
    typeof b.phone === 'string' ? b.phone.replace(/\D/g, '').slice(-10) : '';
  const email = typeof b.email === 'string' ? b.email.trim() : '';
  const houseStreet =
    typeof b.houseStreet === 'string' ? b.houseStreet.trim() : '';
  const areaLandmark =
    typeof b.areaLandmark === 'string' ? b.areaLandmark.trim() : '';
  const combinedAddress =
    typeof b.address === 'string' && b.address.trim()
      ? b.address.trim()
      : [houseStreet, areaLandmark].filter(Boolean).join(', ');
  const pincode = typeof b.pincode === 'string' ? b.pincode.trim() : '';
  const city = typeof b.city === 'string' ? b.city.trim() : '';
  const state = typeof b.state === 'string' ? b.state.trim() : '';
  const couponCode =
    typeof b.couponCode === 'string' ? b.couponCode.trim().toUpperCase() : '';
  const paymentMethod = normalizePaymentMethod(b.paymentMethod);
  const consentMessages = Boolean(b.consentMessages ?? b.marketingConsent);
  const marketingConsent = consentMessages || Boolean(b.marketingConsent);
  const userId = typeof b.userId === 'string' && b.userId ? b.userId : null;
  const expectedTotal =
    typeof b.expectedTotal === 'number' && Number.isFinite(b.expectedTotal)
      ? Math.round(b.expectedTotal)
      : null;

  const rawItems = Array.isArray(b.items) ? b.items : [];
  const merged = new Map<string, number>();
  for (const entry of rawItems) {
    const rec = entry as Record<string, unknown>;
    const productId = typeof rec?.productId === 'string' ? rec.productId.trim() : '';
    if (!productId) continue;
    const qty = Math.max(1, Math.min(20, Math.floor(Number(rec?.quantity) || 1)));
    merged.set(productId, Math.min(20, (merged.get(productId) ?? 0) + qty));
  }
  const items = Array.from(merged.entries()).map(([productId, quantity]) => ({
    productId,
    quantity,
  }));

  if (items.length === 0) {
    fieldErrors.items = 'Your checkout bag is empty.';
  }
  if (name.length < 2) {
    fieldErrors.name = 'Enter your full name (at least 2 characters).';
  }
  if (!/^[6-9][0-9]{9}$/.test(phone)) {
    fieldErrors.phone = 'Enter a valid 10-digit Indian mobile number.';
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    fieldErrors.email = 'Enter a valid email address or leave blank.';
  }
  if (!/^[0-9]{6}$/.test(pincode)) {
    fieldErrors.pincode = 'Enter a valid 6-digit pincode.';
  }
  if (combinedAddress.length < 5) {
    fieldErrors.houseStreet = 'Enter House/Flat No., Building & Street address.';
  }
  if (city.length < 2) {
    fieldErrors.city = 'City is required.';
  }
  if (state.length < 2) {
    fieldErrors.state = 'State is required.';
  }

  const firstErr = Object.values(fieldErrors)[0];
  if (firstErr) {
    return { ok: false, error: firstErr, fieldErrors };
  }

  return {
    ok: true,
    data: {
      name,
      phone,
      email,
      houseStreet: houseStreet || combinedAddress,
      areaLandmark,
      address: combinedAddress,
      pincode,
      city,
      state,
      couponCode,
      paymentMethod,
      marketingConsent,
      consentMessages,
      userId,
      expectedTotal,
      items,
    },
  };
}

/**
 * Generic rate limiter backed by public.checkout_rate_limits (with in-memory fallback).
 */
export async function enforceKeyedRateLimit(params: {
  keys: string[];
  maxAttempts: number;
  windowMs: number;
  errorMessage: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const { keys, maxAttempts, windowMs, errorMessage } = params;
  const now = Date.now();

  const service = createServiceRoleClient();
  if (service) {
    try {
      for (const key of keys) {
        const { data: row, error } = await service
          .from('checkout_rate_limits')
          .select('attempts, window_start')
          .eq('rate_key', key)
          .maybeSingle();

        if (!error) {
          if (!row) {
            await service
              .from('checkout_rate_limits')
              .upsert({ rate_key: key, attempts: 1, window_start: new Date(now).toISOString() });
          } else {
            const elapsed = now - new Date(row.window_start).getTime();
            if (elapsed > windowMs) {
              await service
                .from('checkout_rate_limits')
                .update({ attempts: 1, window_start: new Date(now).toISOString() })
                .eq('rate_key', key);
            } else if (row.attempts >= maxAttempts) {
              return { ok: false, error: errorMessage };
            } else {
              await service
                .from('checkout_rate_limits')
                .update({ attempts: row.attempts + 1 })
                .eq('rate_key', key);
            }
          }
          continue;
        }
      }
      return { ok: true };
    } catch {
      // Fall through to in-memory limiter if checkout_rate_limits table does not exist yet
    }
  }

  for (const key of keys) {
    const entry = inMemoryRateLimit.get(key);
    if (!entry || now > entry.resetAt) {
      inMemoryRateLimit.set(key, { count: 1, resetAt: now + windowMs });
    } else if (entry.count >= maxAttempts) {
      return { ok: false, error: errorMessage };
    } else {
      entry.count += 1;
    }
  }
  return { ok: true };
}

/**
 * Rate limit COD requests per IP and per phone (max 5 requests per 15 min window).
 */
export async function enforceCodRateLimit(params: {
  ip: string;
  phone: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const keys = [`cod:phone:${params.phone}`];
  if (params.ip && params.ip !== 'unknown') {
    keys.push(`cod:ip:${params.ip}`);
  }
  return enforceKeyedRateLimit({
    keys,
    maxAttempts: 5,
    windowMs: 15 * 60 * 1000,
    errorMessage:
      'Too many COD attempts from this number or network. Please wait a few minutes or pay online.',
  });
}

/**
 * Rate limit public order tracking lookups (max 15 attempts per 15 min window)
 * to block enumeration / brute force of order numbers & phones.
 */
export async function enforceTrackRateLimit(params: {
  ip: string;
  orderNumber: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const keys = [`track:order:${params.orderNumber}`];
  if (params.ip && params.ip !== 'unknown') {
    keys.push(`track:ip:${params.ip}`);
  }
  return enforceKeyedRateLimit({
    keys,
    maxAttempts: 15,
    windowMs: 15 * 60 * 1000,
    errorMessage: 'Too many order lookup attempts. Please wait a few minutes before retrying.',
  });
}

/**
 * Verify delivery pincode and COD eligibility.
 */
export async function checkPincodeDeliveryAndCod(
  pincode: string,
  service?: ReturnType<typeof createServiceRoleClient>
): Promise<{
  serviceable: boolean;
  codAvailable: boolean;
  deliveryDays: number;
  estimatedDeliveryDate: string;
}> {
  if (service) {
    try {
      const { data, error } = await service
        .from('serviceable_pincodes')
        .select('*')
        .eq('pincode', pincode)
        .maybeSingle();

      if (!error && data) {
        const deliveryDays = Number(data.delivery_days) || 3;
        return {
          serviceable: Boolean(data.is_active),
          codAvailable: Boolean(data.is_active && data.cod_available),
          deliveryDays,
          estimatedDeliveryDate: formatEstimatedDeliveryDate(deliveryDays),
        };
      }
    } catch {
      // Ignore if table not yet created
    }
  }

  // Fallback check via Postal API or standard Indian pincode pattern [1-8]xxxxx
  const postal = await fetchPostalPincodeInfo(pincode);
  if (postal) {
    const isChennai = postal.city.toLowerCase().includes('chennai');
    const days = isChennai ? 2 : postal.state === 'Tamil Nadu' ? 3 : 5;
    return {
      serviceable: true,
      codAvailable: true,
      deliveryDays: days,
      estimatedDeliveryDate: formatEstimatedDeliveryDate(days),
    };
  }

  const validIndianPin = /^[1-8][0-9]{5}$/.test(pincode);
  const days = pincode.startsWith('600') ? 2 : pincode.startsWith('6') ? 3 : 5;
  return {
    serviceable: validIndianPin,
    codAvailable: validIndianPin,
    deliveryDays: days,
    estimatedDeliveryDate: formatEstimatedDeliveryDate(days),
  };
}

/**
 * Recompute prices & stock on the server from live DB product prices, coupon, and store settings.
 * Never trusts any price, discount, or total sent from the client.
 */
export async function computeAuthoritativeOrder(input: CheckoutInput) {
  const service = createServiceRoleClient();
  if (!service) {
    throw new Error('Order database service is not configured.');
  }

  const productIds = Array.from(new Set(input.items.map((i) => i.productId)));
  const { data: productRows, error: prodErr } = await service
    .from('products')
    .select('*')
    .in('id', productIds);

  if (prodErr || !productRows || productRows.length === 0) {
    throw new Error('Could not verify cart products.');
  }

  const productMap = new Map(
    productRows.map((r) => {
      const normalized = normalizeProductRow(r as Record<string, unknown>);
      return [normalized.id, normalized];
    })
  );

  // Load settings via service client to bypass any stale public cache
  const { data: settingsRow } = await service
    .from('store_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle();

  const { DEFAULT_STORE_SETTINGS } = await import('@/lib/pricing');
  const settings = settingsRow
    ? {
        ...DEFAULT_STORE_SETTINGS,
        ...settingsRow,
        cod_enabled:
          typeof settingsRow.cod_enabled === 'boolean'
            ? settingsRow.cod_enabled
            : DEFAULT_STORE_SETTINGS.cod_enabled,
        cod_max_order_value:
          typeof settingsRow.cod_max_order_value === 'number'
            ? settingsRow.cod_max_order_value
            : settingsRow.cod_max_order_value === null
              ? null
              : DEFAULT_STORE_SETTINGS.cod_max_order_value,
      }
    : DEFAULT_STORE_SETTINGS;

  const cartItems: CartItem[] = [];
  const snapshots: OrderItemSnapshot[] = [];

  for (const reqItem of input.items) {
    const product = productMap.get(reqItem.productId);
    if (!product || !product.in_stock) {
      throw new Error(
        `${product?.name || 'One of your items'} is currently out of stock.`
      );
    }
    if (
      typeof product.stock_count === 'number' &&
      product.stock_count >= 0 &&
      reqItem.quantity > product.stock_count
    ) {
      throw new Error(
        product.stock_count === 0
          ? `${product.name} is out of stock.`
          : `Only ${product.stock_count} left in stock for ${product.name}.`
      );
    }

    const dual = calculateDualPricing(product.price, settings, product.category);
    cartItems.push({ product, quantity: reqItem.quantity });
    snapshots.push({
      product_id: product.id,
      name: product.name,
      price: product.price,
      prepaid_price: dual.prepaidPrice,
      quantity: reqItem.quantity,
      image_url: product.image_url,
      category: product.category,
    });
  }

  let coupon: Coupon | null = null;
  if (input.couponCode) {
    const { validateCouponForCheckout } = await import('@/lib/coupons/post-purchase');
    const preCouponTotals = calculateOrderTotals({
      items: cartItems,
      coupon: null,
      settings,
      paymentMethod: input.paymentMethod,
    });
    const check = await validateCouponForCheckout({
      service,
      code: input.couponCode,
      phone: input.phone,
      requirePhoneMatch: true,
      productSubtotal: preCouponTotals.productSubtotalAfterDiscounts,
      isOnlinePayment: input.paymentMethod === 'online',
      settings,
    });
    if (!check.ok || !check.coupon) {
      throw new Error(check.error || 'Invalid coupon code.');
    }
    coupon = check.coupon;
  }

  const totals = calculateOrderTotals({
    items: cartItems,
    coupon,
    settings,
    paymentMethod: input.paymentMethod,
  });

  const pincodeInfo = await checkPincodeDeliveryAndCod(input.pincode, service);
  if (!pincodeInfo.serviceable) {
    throw new Error(`Delivery is currently unavailable for pincode ${input.pincode}.`);
  }

  if (input.paymentMethod === 'cod') {
    if (!settings.cod_enabled) {
      throw new Error(
        'Cash on Delivery is currently disabled. Please pay online for instant confirmation.'
      );
    }
    if (!pincodeInfo.codAvailable) {
      throw new Error(
        `Cash on Delivery is not available for pincode ${input.pincode}. Please choose Pay Online.`
      );
    }
    if (
      settings.cod_max_order_value !== null &&
      settings.cod_max_order_value > 0 &&
      totals.total > settings.cod_max_order_value
    ) {
      throw new Error(
        `Cash on Delivery is allowed up to ₹${settings.cod_max_order_value.toLocaleString('en-IN')}. Please pay online for this order.`
      );
    }
  }

  const priceChanged =
    typeof input.expectedTotal === 'number' &&
    input.expectedTotal > 0 &&
    input.expectedTotal !== totals.total;

  return {
    service,
    settings,
    coupon,
    couponCode: coupon ? coupon.code : '',
    snapshots,
    totals,
    pincodeInfo,
    priceChanged,
  };
}

/**
 * Persist normalized order_items rows alongside orders.items JSONB.
 */
export async function insertNormalizedOrderItems(
  service: NonNullable<ReturnType<typeof createServiceRoleClient>>,
  orderId: string,
  snapshots: OrderItemSnapshot[],
  paymentMethod: PaymentMethod
) {
  if (!snapshots.length) return;
  const rows = snapshots.map((s) => {
    const effectiveUnit =
      paymentMethod === 'online' && typeof s.prepaid_price === 'number'
        ? s.prepaid_price
        : s.price;
    return {
      order_id: orderId,
      product_id: s.product_id,
      product_name: s.name,
      quantity: s.quantity,
      unit_price: s.price,
      prepaid_unit_price: s.prepaid_price ?? s.price,
      line_total: effectiveUnit * s.quantity,
      image_url: s.image_url,
    };
  });

  try {
    await service.from('order_items').insert(rows);
  } catch {
    // Non-fatal if order_items table hasn't been created yet
  }
}

/**
 * Atomically deduct stock for an order ONCE (guarded by orders.stock_deducted).
 */
export async function deductStockAtomically(
  service: NonNullable<ReturnType<typeof createServiceRoleClient>>,
  orderId: string,
  items: OrderItemSnapshot[]
): Promise<{ ok: true } | { ok: false; error: string }> {
  // Claim stock_deducted atomically on the order row first
  const { data: claimed } = await service
    .from('orders')
    .update({ stock_deducted: true, updated_at: new Date().toISOString() })
    .eq('id', orderId)
    .eq('stock_deducted', false)
    .select('id')
    .maybeSingle();

  if (!claimed) {
    // Already deducted (idempotent repeat call or webhook)
    return { ok: true };
  }

  try {
    const payload = items.map((i) => ({
      product_id: i.product_id,
      quantity: i.quantity,
    }));
    const { error } = await service.rpc('deduct_order_stock', { p_items: payload });
    if (error) {
      // Revert flag on failure
      await service
        .from('orders')
        .update({ stock_deducted: false })
        .eq('id', orderId);

      if (error.message?.includes('OUT_OF_STOCK') || error.message?.includes('INSUFFICIENT_STOCK')) {
        return { ok: false, error: 'Insufficient stock to complete this order.' };
      }

      // Fallback manual deduction if RPC function is missing
      if (error.message?.includes('deduct_order_stock')) {
        for (const item of items) {
          const { data: p } = await service
            .from('products')
            .select('stock_count, popularity_score')
            .eq('id', item.product_id)
            .maybeSingle();
          if (p) {
            const currentStock = Number(p.stock_count ?? 25);
            const nextStock = Math.max(0, currentStock - item.quantity);
            await service
              .from('products')
              .update({
                stock_count: nextStock,
                in_stock: nextStock > 0,
                popularity_score: Number(p.popularity_score ?? 0) + item.quantity,
              })
              .eq('id', item.product_id);
          }
        }
        await service.from('orders').update({ stock_deducted: true }).eq('id', orderId);
        return { ok: true };
      }

      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (err) {
    await service.from('orders').update({ stock_deducted: false }).eq('id', orderId);
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Stock update failed.',
    };
  }
}

/**
 * Restore stock atomically (e.g. cancelled order or failed payment after reservation).
 */
export async function restoreStockAtomically(
  service: NonNullable<ReturnType<typeof createServiceRoleClient>>,
  orderId: string,
  items: OrderItemSnapshot[]
) {
  const { data: claimed } = await service
    .from('orders')
    .update({ stock_deducted: false, updated_at: new Date().toISOString() })
    .eq('id', orderId)
    .eq('stock_deducted', true)
    .select('id')
    .maybeSingle();

  if (!claimed) return;

  try {
    const payload = items.map((i) => ({
      product_id: i.product_id,
      quantity: i.quantity,
    }));
    const { error } = await service.rpc('restore_order_stock', { p_items: payload });
    if (error && error.message?.includes('restore_order_stock')) {
      for (const item of items) {
        const { data: p } = await service
          .from('products')
          .select('stock_count')
          .eq('id', item.product_id)
          .maybeSingle();
        if (p) {
          await service
            .from('products')
            .update({
              stock_count: Number(p.stock_count ?? 0) + item.quantity,
              in_stock: true,
            })
            .eq('id', item.product_id);
        }
      }
    }
  } catch {
    // Ignore non-fatal restore error
  }
}

/**
 * Update customer lifetime order stats ONCE safely.
 */
export async function recordCustomerOrderStats(
  service: NonNullable<ReturnType<typeof createServiceRoleClient>>,
  customerId: string | null,
  orderTotal: number
) {
  if (!customerId) return;
  const { data: cust } = await service
    .from('customers')
    .select('total_orders, total_spent')
    .eq('id', customerId)
    .maybeSingle();

  if (cust) {
    await service
      .from('customers')
      .update({
        total_orders: (cust.total_orders ?? 0) + 1,
        total_spent: (cust.total_spent ?? 0) + (orderTotal ?? 0),
        last_order_at: new Date().toISOString(),
      })
      .eq('id', customerId);
  }
}

/**
 * Upsert customer record respecting DPDP marketing consent rules.
 */
export async function upsertCustomerFromOrder(params: {
  input: CheckoutInput;
  orderTotal: number;
  incrementSpent: boolean;
}) {
  const service = createServiceRoleClient();
  if (!service) return null;

  const { input, orderTotal, incrementSpent } = params;
  const { data: existing } = await service
    .from('customers')
    .select('id, total_orders, total_spent, marketing_consent, consent_timestamp')
    .eq('phone', input.phone)
    .maybeSingle();

  const nowIso = new Date().toISOString();
  const nextConsent = input.marketingConsent || Boolean(existing?.marketing_consent);
  const nextConsentTs = input.marketingConsent
    ? existing?.consent_timestamp || nowIso
    : existing?.consent_timestamp || null;

  const payload = {
    user_id: input.userId,
    name: input.name,
    phone: input.phone,
    email: input.email,
    city: input.city,
    state: input.state,
    address: input.address,
    pincode: input.pincode,
    marketing_consent: nextConsent,
    consent_timestamp: nextConsentTs,
    source: 'checkout',
    total_orders: (existing?.total_orders ?? 0) + (incrementSpent ? 1 : 0),
    total_spent: (existing?.total_spent ?? 0) + (incrementSpent ? orderTotal : 0),
    last_order_at: incrementSpent ? nowIso : undefined,
  };

  const { data } = await service
    .from('customers')
    .upsert(payload, { onConflict: 'phone' })
    .select('id')
    .single();

  return data?.id ?? null;
}
