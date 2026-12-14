import { redirect } from 'next/navigation';
import { AdminDashboardClient } from '@/components/AdminDashboardClient';
import { getAuthenticatedOwner } from '@/lib/auth/owner';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { normalizeProductRow } from '@/lib/validation/product';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const owner = await getAuthenticatedOwner();
  if (!owner) {
    redirect('/admin/login');
  }

  const supabase = createServerSupabaseClient();
  const { data } = await supabase
    .from('products')
    .select('*')
    .order('created_at', { ascending: false });

  const products = (data ?? []).map((row) =>
    normalizeProductRow(row as Record<string, unknown>)
  );

  return (
    <AdminDashboardClient
      initialProducts={products}
      ownerEmail={owner.email ?? ''}
    />
  );
}
