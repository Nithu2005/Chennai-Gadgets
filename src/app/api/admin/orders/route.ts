import { NextResponse } from 'next/server';
import { requireOwnerSession } from '@/lib/auth/owner';
import { updateAdminOrderById } from '@/lib/orders/admin';
import { createServiceRoleClient } from '@/lib/supabase/server';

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
    owner_notes?: unknown;
    mark_seen?: unknown;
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

  if (body.order_status !== undefined) {
    const raw = String(body.order_status).trim().toLowerCase();
    if (!VALID_ORDER_STATUSES.includes(raw as (typeof VALID_ORDER_STATUSES)[number])) {
      return NextResponse.json({ error: 'Invalid order status.' }, { status: 400 });
    }
  }
  if (body.payment_status !== undefined) {
    const ps = String(body.payment_status).trim().toLowerCase();
    if (!VALID_PAYMENT_STATUSES.includes(ps as (typeof VALID_PAYMENT_STATUSES)[number])) {
      return NextResponse.json({ error: 'Invalid payment status.' }, { status: 400 });
    }
  }

  const service = createServiceRoleClient() ?? auth.supabase;
  const result = await updateAdminOrderById(service, id, body);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({ order: result.order, events: result.events });
}
