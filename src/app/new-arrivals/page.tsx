import type { Metadata } from 'next';
import { CatalogListingClient } from '@/components/CatalogListingClient';
import { getNewArrivalsList } from '@/lib/new-arrivals';
import { fetchPublicProducts } from '@/lib/products';
import { fetchStoreSettings } from '@/lib/store-data';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'New Arrivals — Latest Watches & Gadgets',
  description:
    'Discover the newest Men\'s Watches, Women\'s Watches, Smart Watches, Earbuds, Headphones, Accessories, and Home Gadgets at Chennai Gadgets.',
};

export default async function NewArrivalsPage() {
  const [{ products }, settings] = await Promise.all([
    fetchPublicProducts(),
    fetchStoreSettings(),
  ]);

  const newest = getNewArrivalsList(products);

  return (
    <CatalogListingClient
      title="New Arrivals"
      subtitle="Our most recently added watches, audio gear, accessories & smart gadgets."
      breadcrumbLabel="New Arrivals"
      products={newest}
      settings={settings}
      initialSort="newest"
      showNewBadges
    />
  );
}
