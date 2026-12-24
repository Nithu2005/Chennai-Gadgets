import { notFound, redirect } from 'next/navigation';
import { AdminShippingLabelPrintClient } from '@/components/AdminShippingLabelPrintClient';
import { getAuthenticatedOwner } from '@/lib/auth/owner';
import { createServiceRoleClient } from '@/lib/supabase/server';
import type { OrderRecord } from '@/types/store';

export const dynamic = 'force-dynamic';

export default async function AdminOrderShippingLabelPage({
  params,
}: {
  params: { id: string };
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

  return <AdminShippingLabelPrintClient order={order as OrderRecord} />;
}
