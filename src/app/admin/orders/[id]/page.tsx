import { notFound, redirect } from 'next/navigation';
import { AdminOrderDetailClient } from '@/components/AdminOrderDetailClient';
import { getAuthenticatedOwner } from '@/lib/auth/owner';
import { sanitizeOrdersReturnUrl } from '@/lib/couriers';
import { fetchOrderCouponSummary } from '@/lib/coupons/post-purchase';
import { ensureOrderEventsNewestFirst } from '@/lib/orders/admin';
import { createServiceRoleClient } from '@/lib/supabase/server';
import type { Coupon, OrderRecord } from '@/types/store';

export const dynamic = 'force-dynamic';

export default async function AdminOrderDetailPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams?: { returnTo?: string | string[]; print?: string };
}) {
  const owner = await getAuthenticatedOwner();
  if (!owner) {
    redirect('/admin/login');
  }

  const service = createServiceRoleClient();
  if (!service) {
    notFound();
  }

  const { data: order, error } = await service
    .from('orders')
    .select('*')
    .eq('id', params.id)
    .maybeSingle();

  if (error || !order) {
    notFound();
  }

  // Mark order as seen automatically when opened by owner
  if (!order.seen_at) {
    const seenAt = new Date().toISOString();
    await service.from('orders').update({ seen_at: seenAt }).eq('id', order.id);
    order.seen_at = seenAt;
  }

  const [events, couponSummary, usedCouponRes] = await Promise.all([
    ensureOrderEventsNewestFirst(service, order as OrderRecord),
    fetchOrderCouponSummary(service, order.id),
    order.coupon_id
      ? service.from('coupons').select('*').eq('id', order.coupon_id).maybeSingle()
      : order.coupon_code
        ? service.from('coupons').select('*').ilike('code', order.coupon_code).maybeSingle()
        : Promise.resolve({ data: null }),
  ]);

  const backHref = sanitizeOrdersReturnUrl(searchParams?.returnTo);
  const initialPrintMode = searchParams?.print === 'label' ? 'label' : 'all';

  return (
    <AdminOrderDetailClient
      initialOrder={order as OrderRecord}
      initialEvents={events}
      initialEarnedCoupon={couponSummary.earnedCoupon}
      initialMessageLogs={couponSummary.messageLogs}
      initialUsedCoupon={(usedCouponRes?.data as Coupon | null) ?? null}
      backHref={backHref}
      initialPrintMode={initialPrintMode}
    />
  );
}
