import { NextResponse } from 'next/server';
import { requireOwnerSession } from '@/lib/auth/owner';
import {
  ensureOrderEventsNewestFirst,
  updateAdminOrderById,
} from '@/lib/orders/admin';
import { createServiceRoleClient } from '@/lib/supabase/server';
import type { OrderRecord } from '@/types/store';

export async function GET(
  _request: Request,
  context: { params: { id: string } }
) {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  const id = (context.params.id ?? '').trim();
  if (!id) {
    return NextResponse.json({ error: 'Order ID is required.' }, { status: 400 });
  }

  const service = createServiceRoleClient() ?? auth.supabase;
  const { data: order, error } = await service
    .from('orders')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (error || !order) {
    return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
  }

  if (!order.seen_at) {
    const seenAt = new Date().toISOString();
    await service
      .from('orders')
      .update({ seen_at: seenAt })
      .eq('id', order.id);
    order.seen_at = seenAt;
  }

  const events = await ensureOrderEventsNewestFirst(
    service,
    order as OrderRecord
  );

  return NextResponse.json({ order, events });
}

export async function PATCH(
  request: Request,
  context: { params: { id: string } }
) {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  const id = (context.params.id ?? '').trim();
  if (!id) {
    return NextResponse.json({ error: 'Order ID is required.' }, { status: 400 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const service = createServiceRoleClient() ?? auth.supabase;
  const result = await updateAdminOrderById(service, id, body);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({ order: result.order, events: result.events });
}
