import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ProductDetailClient } from '@/components/ProductDetailClient';
import { STORE_NAME } from '@/lib/constants';
import { formatINR } from '@/lib/format';
import {
  fetchApprovedReviewsForProduct,
  fetchPublicProductById,
  fetchSimilarProducts,
} from '@/lib/products';
import { fetchStoreSettings } from '@/lib/store-data';

export const dynamic = 'force-dynamic';

interface ProductPageProps {
  params: { id: string };
}

export async function generateMetadata({
  params,
}: ProductPageProps): Promise<Metadata> {
  const { product } = await fetchPublicProductById(params.id);
  if (!product) {
    return { title: 'Product Not Found' };
  }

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

export default async function ProductPage({ params }: ProductPageProps) {
  const { product, error, notFound: isMissing } = await fetchPublicProductById(
    params.id
  );

  if (isMissing) {
    notFound();
  }

  if (error || !product) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 text-center bg-rg-blush">
        <div className="max-w-md rounded-2xl border border-rg-border bg-white p-6">
          <h1 className="font-heading text-lg font-bold text-rg-rosewood">Unable to load product</h1>
          <p className="text-sm text-rg-muted-on-white mt-1">
            {error ?? 'Please try refreshing the page.'}
          </p>
          <a
            href="/"
            className="inline-block mt-4 px-5 py-2.5 rounded-xl bg-rg-primary text-white text-sm font-semibold"
          >
            Back to Store
          </a>
        </div>
      </div>
    );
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
