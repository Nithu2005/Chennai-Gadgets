import { redirect } from 'next/navigation';
import { AdminLoginForm } from '@/components/AdminLoginForm';
import { getAuthenticatedOwner } from '@/lib/auth/owner';
import { getSupabaseEnv } from '@/lib/supabase/env';

export const dynamic = 'force-dynamic';

export default async function AdminLoginPage() {
  const owner = await getAuthenticatedOwner();
  if (owner) {
    redirect('/admin');
  }

  const { isConfigured } = getSupabaseEnv();
  return <AdminLoginForm isConfigured={isConfigured} />;
}
