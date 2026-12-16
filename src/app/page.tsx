import { StorefrontClient } from '@/components/StorefrontClient';
import { fetchPublicProducts } from '@/lib/products';
import {
  fetchActiveHeroBanners,
  fetchApprovedReviews,
  fetchStoreSettings,
} from '@/lib/store-data';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [{ products, error }, banners, settings, approvedReviews] =
    await Promise.all([
      fetchPublicProducts(),
      fetchActiveHeroBanners(),
      fetchStoreSettings(),
      fetchApprovedReviews(6),
    ]);

  return (
    <StorefrontClient
      initialProducts={products}
      banners={banners}
      settings={settings}
      approvedReviews={approvedReviews}
      initialError={error}
    />
  );
}
