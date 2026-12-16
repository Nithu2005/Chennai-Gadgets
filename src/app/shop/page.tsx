import type { Metadata } from 'next';
import {
  CatalogListingClient,
  type SortOption,
} from '@/components/CatalogListingClient';
import { fetchPublicProducts } from '@/lib/products';
import { fetchStoreSettings } from '@/lib/store-data';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Shop All Gadgets',
  description:
    'Browse watches, smart watches, wireless earbuds, headphones, accessories, and home gadgets at Chennai Gadgets.',
};

export default async function ShopPage({
  searchParams,
}: {
  searchParams?: { q?: string; sort?: string; tag?: string };
}) {
  const [{ products }, settings] = await Promise.all([
    fetchPublicProducts(),
    fetchStoreSettings(),
  ]);

  const validSorts: SortOption[] = [
    'popularity',
    'price-asc',
    'price-desc',
    'newest',
    'discount',
  ];
  const sort = validSorts.includes(searchParams?.sort as SortOption)
    ? (searchParams?.sort as SortOption)
    : 'popularity';

  return (
    <CatalogListingClient
      title={searchParams?.tag ? searchParams.tag : 'All Gadgets'}
      subtitle="Filter by price, brand, colour, rating, or discount — extra 25% OFF on prepaid orders."
      breadcrumbLabel="Shop"
      products={products}
      settings={settings}
      initialQuery={searchParams?.q ?? ''}
      initialSort={sort}
      initialTag={searchParams?.tag ?? ''}
    />
  );
}
