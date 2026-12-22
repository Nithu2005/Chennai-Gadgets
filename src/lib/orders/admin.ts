import { normalizeCourierName } from '@/lib/couriers';
import { sendCustomerStatusUpdateEmail } from '@/lib/email';
import { dispatchBackgroundTask, recordOrderEvent } from '@/lib/notifications/owner';
import { restoreStockAtomically } from '@/lib/orders/server';
import {
  isOnlinePaymentMethod,
  normalizeOrderStatus,
  ORDER_STATUS_LABELS,
} from '@/lib/pricing';
import { revalidateStorefrontPages } from '@/lib/revalidate-store';
import { createServiceRoleClient } from '@/lib/supabase/server';
import type {
  OrderEventRecord,
  OrderItemSnapshot,
  OrderRecord,
} from '@/types/store';

export interface AdminOrderUpdateInput {
  order_status?: unknown;
  payment_status?: unknown;
  courier_name?: unknown;
  tracking_number?: unknown;
  owner_notes?: unknown;
  mark_seen?: unknown;
}

const VALID_PAYMENT_STATUSES = [
  'pending',
  'paid',
  'failed',
  'refunded',
  'cod_pending',
  'cod_collected',
] as const;

/**
 * Fetches `order_events` for an order sorted newest-first, and automatically
 * backfills the missing "Order placed" event (using the order's `created_at`)
 * if none exists yet.
 */
export async function ensureOrderEventsNewestFirst(
  service: ReturnType<typeof createServiceRoleClient>,
  order: Pick<OrderRecord, 'id' | 'order_number' | 'payment_method' | 'total_amount' | 'created_at'>
): Promise<OrderEventRecord[]> {
  if (!service) return [];

  let rows: OrderEventRecord[] = [];
  let tableMissing = false;

  try {
    const { data, error } = await service
      .from('order_events')
      .select('*')
      .eq('order_id', order.id)
      .order('created_at', { ascending: false });

    if (error) {
      tableMissing = true;
    } else if (Array.isArray(data)) {
      rows = data as OrderEventRecord[];
    }
  } catch {
    tableMissing = true;
  }

  const hasPlaced = rows.some(
    (e) => e.event === 'placed' || e.event === 'order_placed'
  );

  if (!hasPlaced) {
    const isOnline = isOnlinePaymentMethod(order.payment_method);
    const detail = isOnline
      ? `Order ${order.order_number} placed (Online Payment)`
      : `Order ${order.order_number} placed (Cash on Delivery)`;

    if (!tableMissing) {
      try {
        const { data: inserted } = await service
          .from('order_events')
          .insert({
            order_id: order.id,
            event: 'order_placed',
            detail,
            created_at: order.created_at,
          })
          .select('*')
          .maybeSingle();

        if (inserted) {
          rows = [...rows, inserted as OrderEventRecord];
        } else {
          rows = [
            ...rows,
            {
              id: `backfill-placed-${order.id}`,
              order_id: order.id,
              event: 'order_placed',
              detail,
              created_at: order.created_at,
            },
          ];
        }
      } catch {
        rows = [
          ...rows,
          {
            id: `backfill-placed-${order.id}`,
            order_id: order.id,
            event: 'order_placed',
            detail,
            created_at: order.created_at,
          },
        ];
      }
    } else {
      rows = [
        ...rows,
        {
          id: `backfill-placed-${order.id}`,
          order_id: order.id,
          event: 'order_placed',
          detail,
          created_at: order.created_at,
        },
      ];
    }
  }

  return rows.sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

/**
 * Shared owner-side order updater used by /api/admin/orders/[id], /api/admin/orders, and store-ops.
 * Logs order_events for every change, emails courier + tracking on status change, restores stock on cancel,
 * and returns updated order + newest-first events.
 */
export async function updateAdminOrderById(
  service: ReturnType<typeof createServiceRoleClient>,
  id: string,
  body: AdminOrderUpdateInput
): Promise<
  | { ok: true; order: OrderRecord; events: OrderEventRecord[] }
  | { ok: false; status: number; error: string }
> {
  if (!service) {
    return { ok: false, status: 500, error: 'Database service unavailable.' };
  }

  const { data: existing } = await service
    .from('orders')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (!existing) {
    return { ok: false, status: 404, error: 'Order not found.' };
  }

  const prevStatus = normalizeOrderStatus(existing.order_status);
  const updates: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (body.mark_seen) {
    updates.seen_at = existing.seen_at || new Date().toISOString();
  }

  let statusChangedTo: string | null = null;
  if (body.order_status !== undefined) {
    const nextStatus = normalizeOrderStatus(body.order_status);
    updates.order_status = nextStatus;
    if (nextStatus !== prevStatus) {
      statusChangedTo = nextStatus;
    }
  }

  if (body.payment_status !== undefined) {
    const ps = String(body.payment_status).trim().toLowerCase();
    if (
      (VALID_PAYMENT_STATUSES as readonly string[]).includes(ps)
    ) {
      updates.payment_status = ps;
    }
  }

  if (body.courier_name !== undefined) {
    updates.courier_name = normalizeCourierName(body.courier_name);
  }

  if (body.tracking_number !== undefined) {
    updates.tracking_number = String(body.tracking_number ?? '').trim();
  }

  if (body.owner_notes !== undefined) {
    updates.owner_notes = String(body.owner_notes ?? '').trim();
  }

  let updated: Record<string, unknown> | null = null;
  let updateErrorMsg: string | null = null;

  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await service
      .from('orders')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();
    if (!res.error && res.data) {
      updated = res.data as Record<string, unknown>;
      updateErrorMsg = null;
      break;
    }
    const msg = res.error?.message || 'Unable to update order.';
    // Graceful fallback if courier_name column has not been migrated yet
    if (/courier_name/i.test(msg) && 'courier_name' in updates) {
      delete updates.courier_name;
      continue;
    }
    updateErrorMsg = msg;
    break;
  }

  if (!updated || updateErrorMsg) {
    return {
      ok: false,
      status: 400,
      error: updateErrorMsg || 'Unable to update order.',
    };
  }

  const typedUpdated = updated as unknown as OrderRecord;

  if (statusChangedTo) {
    const label =
      ORDER_STATUS_LABELS[statusChangedTo as keyof typeof ORDER_STATUS_LABELS] ||
      statusChangedTo;
    const activeCourier =
      (typedUpdated.courier_name ?? (updates.courier_name as string | undefined) ?? '').trim();
    const activeTracking = (typedUpdated.tracking_number ?? '').trim();
    const shippingExtra =
      statusChangedTo === 'shipped' && (activeCourier || activeTracking)
        ? ` (${[activeCourier, activeTracking].filter(Boolean).join(' · ')})`
        : '';

    await recordOrderEvent(
      service,
      id,
      'status_changed',
      `Status changed from ${ORDER_STATUS_LABELS[prevStatus]} to ${label}${shippingExtra}`
    );

    if (typedUpdated.customer_email) {
      dispatchBackgroundTask(
        sendCustomerStatusUpdateEmail({
          orderNumber: typedUpdated.order_number,
          customerName: typedUpdated.customer_name,
          customerEmail: typedUpdated.customer_email,
          orderStatus: statusChangedTo,
          courierName: activeCourier || null,
          trackingNumber: activeTracking || null,
        }).then(async (emailRes) => {
          if (emailRes?.sent) {
            await recordOrderEvent(
              service,
              id,
              'notification_sent',
              `Status update email (${label}) sent to ${typedUpdated.customer_email}`
            );
          }
        })
      );
    }
  }

  if (
    body.payment_status === 'cod_collected' &&
    existing.payment_status !== 'cod_collected'
  ) {
    await recordOrderEvent(
      service,
      id,
      'cod_collected',
      'Cash on Delivery marked as collected'
    );
  }

  const trackingChanged =
    body.tracking_number !== undefined &&
    String(body.tracking_number ?? '').trim() !== (existing.tracking_number || '');
  const courierChanged =
    body.courier_name !== undefined &&
    normalizeCourierName(body.courier_name) !== (existing.courier_name || '');

  if (trackingChanged || courierChanged) {
    const savedTrk = String(typedUpdated.tracking_number || '').trim();
    const savedCourier = normalizeCourierName(
      typedUpdated.courier_name ?? body.courier_name ?? existing.courier_name
    );
    const detail = savedTrk
      ? `Tracking saved${savedCourier ? ` (${savedCourier})` : ''}: ${savedTrk}`
      : savedCourier
        ? `Courier set to ${savedCourier}`
        : 'Tracking cleared';

    await recordOrderEvent(service, id, 'tracking_updated', detail);
  }

  if (
    body.owner_notes !== undefined &&
    String(body.owner_notes ?? '').trim() !== (existing.owner_notes || '')
  ) {
    const nextNotes = String(body.owner_notes ?? '').trim();
    await recordOrderEvent(
      service,
      id,
      'note_added',
      nextNotes ? `Notes edited: ${nextNotes.slice(0, 120)}` : 'Private owner notes cleared'
    );
  }

  if (
    updates.order_status === 'cancelled' &&
    prevStatus !== 'cancelled'
  ) {
    if (existing.stock_deducted) {
      const items = Array.isArray(existing.items)
        ? (existing.items as OrderItemSnapshot[])
        : [];
      await restoreStockAtomically(service, existing.id, items);
      revalidateStorefrontPages(items.map((i) => i.product_id));
    }

    const {
      releaseCouponForOrder,
      voidEarnedCouponForOrder,
    } = await import('@/lib/coupons/post-purchase');
    await releaseCouponForOrder(service, existing.id, 'Order cancelled');
    await voidEarnedCouponForOrder(service, existing.id, 'Order cancelled');
  }

  if (
    body.payment_status === 'refunded' &&
    existing.payment_status !== 'refunded'
  ) {
    const {
      releaseCouponForOrder,
      voidEarnedCouponForOrder,
    } = await import('@/lib/coupons/post-purchase');
    await voidEarnedCouponForOrder(service, existing.id, 'Order refunded');
    await releaseCouponForOrder(service, existing.id, 'Order refunded');
  }

  if (updates.order_status === 'delivered' && prevStatus !== 'delivered') {
    const { activateScheduledCouponForOrder } = await import('@/lib/coupons/post-purchase');
    await activateScheduledCouponForOrder(service, existing.id);
  }

  const events = await ensureOrderEventsNewestFirst(service, typedUpdated);

  return { ok: true, order: typedUpdated, events };
}
