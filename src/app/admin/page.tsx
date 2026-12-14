import { redirect } from 'next/navigation';
import { AdminDashboardClient } from '@/components/AdminDashboardClient';
import { getAuthenticatedOwner } from '@/lib/auth/owner';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import type { Product } from '@/types/product';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const owner = await getAuthenticatedOwner();
  if (!owner) {
    redirect('/admin/login');
  }

  const supabase = createServerSupabaseClient();
  const { data } = await supabase
    .from('products')
    .select('id, name, price, category, description, image_url, in_stock, created_at')
    .order('created_at', { ascending: false });

  return (
    <AdminDashboardClient
      initialProducts={(data ?? []) as Product[]}
      ownerEmail={owner.email ?? ''}
    />
  );
}
