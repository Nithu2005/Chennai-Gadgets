import { redirect } from 'next/navigation';
import { AdminDashboardClient } from '@/components/AdminDashboardClient';
import { getAuthenticatedOwner } from '@/lib/auth/owner';
import { DEFAULT_STORE_SETTINGS } from '@/lib/pricing';
import { DEFAULT_HERO_BANNERS } from '@/lib/store-data';
import { attachVideosToProducts } from '@/lib/supabase/product-write';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { normalizeProductRow } from '@/lib/validation/product';
import type {
  Coupon,
  CustomerRecord,
  HeroBanner,
  OrderRecord,
  Review,
  ServiceablePincode,
  StoreSettings,
} from '@/types/store';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const owner = await getAuthenticatedOwner();
  if (!owner) {
    redirect('/admin/login');
  }

  const supabase = createServerSupabaseClient();

  const [
    productsRes,
    ordersRes,
    customersRes,
    reviewsRes,
    bannersRes,
    couponsRes,
    pincodesRes,
    settingsRes,
  ] = await Promise.all([
    supabase.from('products').select('*').order('created_at', { ascending: false }),
    supabase.from('orders').select('*').order('created_at', { ascending: false }),
    supabase.from('customers').select('*').order('created_at', { ascending: false }),
    supabase.from('reviews').select('*').order('created_at', { ascending: false }),
    supabase.from('hero_banners').select('*').order('sort_order', { ascending: true }),
    supabase.from('coupons').select('*').order('created_at', { ascending: false }),
    supabase.from('serviceable_pincodes').select('*').order('pincode', { ascending: true }),
    supabase.from('store_settings').select('*').eq('id', 1).maybeSingle(),
  ]);

  const rawProducts = (productsRes.data ?? []).map((row) =>
    normalizeProductRow(row as Record<string, unknown>)
  );
  const products = await attachVideosToProducts(supabase, rawProducts);

  return (
    <AdminDashboardClient
      ownerEmail={owner.email ?? ''}
      initialProducts={products}
      initialOrders={(ordersRes.data ?? []) as OrderRecord[]}
      initialCustomers={(customersRes.data ?? []) as CustomerRecord[]}
      initialReviews={(reviewsRes.data ?? []) as Review[]}
      initialBanners={
        bannersRes.data && bannersRes.data.length > 0
          ? (bannersRes.data as HeroBanner[])
          : DEFAULT_HERO_BANNERS
      }
      initialCoupons={(couponsRes.data ?? []) as Coupon[]}
      initialPincodes={(pincodesRes.data ?? []) as ServiceablePincode[]}
      initialSettings={(settingsRes.data as StoreSettings) ?? DEFAULT_STORE_SETTINGS}
    />
  );
}
