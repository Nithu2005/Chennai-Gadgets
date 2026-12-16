import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ProductDetailClient } from '@/components/ProductDetailClient';
import { STORE_NAME } from '@/lib/constants';
import { formatINR } from '@/lib/format';
import {
  fetchApprovedReviewsForProduct,
  fetchPublicProductBySlug,
  fetchSimilarProducts,
} from '@/lib/products';
import { fetchStoreSettings } from '@/lib/store-data';

export const dynamic = 'force-dynamic';

const VALID_CATEGORY_SLUGS = new Set([
  'men-watches',
  'women-watches',
  'watches',
  'smart-watches',
  'earbuds',
  'headphones',
  'accessories',
  'home-gadgets',
]);

interface CleanProductPageProps {
  params: { categorySlug: string; productSlug: string };
}

export async function generateMetadata({
  params,
}: CleanProductPageProps): Promise<Metadata> {
  if (!VALID_CATEGORY_SLUGS.has(params.categorySlug)) {
    return { title: 'Product Not Found' };
  }
  const { product } = await fetchPublicProductBySlug(params.productSlug);
  if (!product) return { title: 'Product Not Found' };

  return {
    title: `${product.name} (${formatINR(product.price)})`,
    description:
      product.description ||
      `Buy ${product.name} for ${formatINR(product.price)} at ${STORE_NAME}. Extra 25% OFF on prepaid orders.`,
    openGraph: {
      title: `${product.name} - ${formatINR(product.price)} | ${STORE_NAME}`,
      description: product.description,
      images: product.image_url ? [{ url: product.image_url }] : undefined,
    },
  };
}

export default async function CleanCategoryProductPage({
  params,
}: CleanProductPageProps) {
  if (!VALID_CATEGORY_SLUGS.has(params.categorySlug)) {
    notFound();
  }

  const { product, notFound: missing } = await fetchPublicProductBySlug(
    params.productSlug
  );
  if (missing || !product) {
    notFound();
  }

  const [similarProducts, reviews, settings] = await Promise.all([
    fetchSimilarProducts(product.category, product.id),
    fetchApprovedReviewsForProduct(product.id),
    fetchStoreSettings(),
  ]);

  return (
    <ProductDetailClient
      product={product}
      similarProducts={similarProducts}
      reviews={reviews}
      settings={settings}
    />
  );
}
