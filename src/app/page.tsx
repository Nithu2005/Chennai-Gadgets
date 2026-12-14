import { StorefrontClient } from '@/components/StorefrontClient';
import { fetchPublicProducts } from '@/lib/products';
import { PRODUCT_CATEGORIES } from '@/types/product';

export const dynamic = 'force-dynamic';

interface HomePageProps {
  searchParams?: {
    category?: string;
    q?: string;
  };
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const { products, error } = await fetchPublicProducts();

  const rawCategory = searchParams?.category ?? 'All';
  const validCategory = (PRODUCT_CATEGORIES as readonly string[]).includes(rawCategory)
    ? rawCategory
    : 'All';
  const query = typeof searchParams?.q === 'string' ? searchParams.q : '';

  return (
    <StorefrontClient
      initialProducts={products}
      initialError={error}
      initialCategory={validCategory}
      initialQuery={query}
    />
  );
}
