import crypto from 'crypto';
import { calculateOrderTotals } from '@/lib/pricing';
import { fetchStoreSettings } from '@/lib/store-data';
import { createServiceRoleClient } from '@/lib/supabase/server';
import { normalizeProductRow } from '@/lib/validation/product';
import type { CartItem } from '@/types/product';
import type { Coupon, OrderItemSnapshot, PaymentMethod } from '@/types/store';

export function generateOrderNumber(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = crypto.randomInt(1000, 9999);
  return `CG-${y}${m}${d}-${rand}`;
}

export interface CheckoutInput {
  name: string;
  phone: string;
  email: string;
  address: string;
  pincode: string;
  city: string;
  state: string;
  couponCode: string;
  paymentMethod: PaymentMethod;
  marketingConsent: boolean;
  userId: string | null;
  items: Array<{ productId: string; quantity: number }>;
}

export function validateCheckoutInput(
  raw: unknown
): { ok: true; data: CheckoutInput } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Invalid checkout data.' };
  }

  const b = raw as Record<string, unknown>;
  const name = typeof b.name === 'string' ? b.name.trim() : '';
  const phone = typeof b.phone === 'string' ? b.phone.replace(/\D/g, '').slice(-10) : '';
  const email = typeof b.email === 'string' ? b.email.trim() : '';
  const address = typeof b.address === 'string' ? b.address.trim() : '';
  const pincode = typeof b.pincode === 'string' ? b.pincode.trim() : '';
  const city = typeof b.city === 'string' ? b.city.trim() : '';
  const state = typeof b.state === 'string' ? b.state.trim() : '';
  const couponCode = typeof b.couponCode === 'string' ? b.couponCode.trim().toUpperCase() : '';
  const paymentMethod: PaymentMethod =
    b.paymentMethod === 'prepaid' ? 'prepaid' : 'whatsapp_cod';
  const marketingConsent = Boolean(b.marketingConsent);
  const userId = typeof b.userId === 'string' && b.userId ? b.userId : null;

  const rawItems = Array.isArray(b.items) ? b.items : [];
  const items = rawItems
    .map((entry) => ({
      productId:
        typeof (entry as Record<string, unknown>)?.productId === 'string'
          ? String((entry as Record<string, unknown>).productId)
          : '',
      quantity: Math.max(
        1,
        Math.min(20, Math.floor(Number((entry as Record<string, unknown>)?.quantity) || 1))
      ),
    }))
    .filter((i) => i.productId.length > 0);

  if (items.length === 0) {
    return { ok: false, error: 'Your cart is empty.' };
  }
  if (name.length < 2) {
    return { ok: false, error: 'Please enter your full name.' };
  }
  if (!/^[6-9][0-9]{9}$/.test(phone)) {
    return { ok: false, error: 'Please enter a valid 10-digit mobile number.' };
  }
  if (address.length < 5) {
    return { ok: false, error: 'Please enter your full delivery address.' };
  }
  if (!/^[0-9]{6}$/.test(pincode)) {
    return { ok: false, error: 'Please enter a valid 6-digit pincode.' };
  }
  if (!city || !state) {
    return { ok: false, error: 'City and State are required.' };
  }

  return {
    ok: true,
    data: {
      name,
      phone,
      email,
      address,
      pincode,
      city,
      state,
      couponCode,
      paymentMethod,
      marketingConsent,
      userId,
      items,
    },
  };
}

/**
 * Recompute prices on the server from live DB product prices, coupon, and store settings.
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

  const cartItems: CartItem[] = [];
  const snapshots: OrderItemSnapshot[] = [];

  for (const reqItem of input.items) {
    const product = productMap.get(reqItem.productId);
    if (!product || !product.in_stock) {
      throw new Error(
        `${product?.name || 'One of your items'} is currently out of stock.`
      );
    }
    cartItems.push({ product, quantity: reqItem.quantity });
    snapshots.push({
      product_id: product.id,
      name: product.name,
      price: product.price,
      quantity: reqItem.quantity,
      image_url: product.image_url,
      category: product.category,
    });
  }

  let coupon: Coupon | null = null;
  if (input.couponCode) {
    const { data: couponRow } = await service
      .from('coupons')
      .select('*')
      .ilike('code', input.couponCode)
      .eq('is_active', true)
      .maybeSingle();
    if (couponRow) {
      coupon = couponRow as Coupon;
    }
  }

  const settings = await fetchStoreSettings();
  const totals = calculateOrderTotals({
    items: cartItems,
    coupon,
    settings,
    paymentMethod: input.paymentMethod,
  });

  return {
    service,
    settings,
    couponCode: coupon ? coupon.code : '',
    snapshots,
    totals,
  };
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
