import { NextResponse } from 'next/server';
import { requireOwnerSession } from '@/lib/auth/owner';
import { restoreStockAtomically } from '@/lib/orders/server';
import { normalizeOrderStatus } from '@/lib/pricing';
import { revalidateStorefrontPages } from '@/lib/revalidate-store';
import { createServiceRoleClient } from '@/lib/supabase/server';
import type { OrderItemSnapshot } from '@/types/store';

const VALID_ORDER_STATUSES = [
  'placed',
  'confirmed',
  'packed',
  'shipped',
  'delivered',
  'cancelled',
] as const;

const VALID_PAYMENT_STATUSES = [
  'pending',
  'paid',
  'failed',
  'refunded',
  'cod_pending',
  'cod_collected',
] as const;

export async function GET(request: Request) {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const status = url.searchParams.get('order_status')?.trim().toLowerCase() || '';
  const paymentMethod = url.searchParams.get('payment_method')?.trim().toLowerCase() || '';
  const paymentStatus = url.searchParams.get('payment_status')?.trim().toLowerCase() || '';
  const q = url.searchParams.get('q')?.trim() || '';

  const service = createServiceRoleClient() ?? auth.supabase;
  let query = service
    .from('orders')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200);

  if (status) {
    query = query.ilike('order_status', status);
  }
  if (paymentMethod) {
    query = query.eq('payment_method', paymentMethod);
  }
  if (paymentStatus) {
    query = query.eq('payment_status', paymentStatus);
  }
  if (q) {
    query = query.or(
      `order_number.ilike.%${q}%,customer_phone.ilike.%${q}%,customer_name.ilike.%${q}%`
    );
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ orders: data ?? [] });
}

export async function PATCH(request: Request) {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  let body: {
    id?: unknown;
    order_status?: unknown;
    payment_status?: unknown;
    tracking_number?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const id = typeof body.id === 'string' ? body.id.trim() : '';
  if (!id) {
    return NextResponse.json({ error: 'Order ID is required.' }, { status: 400 });
  }

  const service = createServiceRoleClient() ?? auth.supabase;
  const { data: existing } = await service
    .from('orders')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
  }

  const updates: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (body.order_status !== undefined) {
    const normalized = normalizeOrderStatus(body.order_status);
    if (!VALID_ORDER_STATUSES.includes(normalized)) {
      return NextResponse.json({ error: 'Invalid order status.' }, { status: 400 });
    }
    updates.order_status = normalized;
  }

  if (body.payment_status !== undefined) {
    const ps = String(body.payment_status).trim().toLowerCase();
    if (
      !VALID_PAYMENT_STATUSES.includes(
        ps as (typeof VALID_PAYMENT_STATUSES)[number]
      )
    ) {
      return NextResponse.json({ error: 'Invalid payment status.' }, { status: 400 });
    }
    updates.payment_status = ps;
  }

  if (body.tracking_number !== undefined) {
    updates.tracking_number = String(body.tracking_number ?? '').trim();
  }

  const { data: updated, error } = await service
    .from('orders')
    .update(updates)
    .eq('id', id)
    .select('*')
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  if (
    updates.order_status === 'cancelled' &&
    normalizeOrderStatus(existing.order_status) !== 'cancelled' &&
    existing.stock_deducted
  ) {
    const items = Array.isArray(existing.items)
      ? (existing.items as OrderItemSnapshot[])
      : [];
    await restoreStockAtomically(service, existing.id, items);
    revalidateStorefrontPages(items.map((i) => i.product_id));
  }

  return NextResponse.json({ order: updated });
}
