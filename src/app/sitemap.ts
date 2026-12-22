import type { MetadataRoute } from 'next';
import { fetchPublicProducts } from '@/lib/products';
import { getProductCanonicalPath } from '@/lib/validation/product';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl =
    process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, '') ||
    'https://chennai-gadgets.vercel.app';

  const staticPaths = [
    '/',
    '/new-arrivals',
    '/shop',
    '/men-watches',
    '/women-watches',
    '/watches',
    '/smart-watches',
    '/earbuds-headphones',
    '/earbuds',
    '/headphones',
    '/accessories',
    '/home-gadgets',
    '/track-order',
    '/about',
    '/contact',
    '/faq',
    '/shipping-policy',
    '/refund-and-return-policy',
    '/cancellation-policy',
    '/privacy-policy',
    '/terms-and-conditions',
  ];

  const { products } = await fetchPublicProducts();

  const entries: MetadataRoute.Sitemap = staticPaths.map((p) => ({
    url: `${baseUrl}${p}`,
    changeFrequency: 'daily',
    priority: p === '/' ? 1 : 0.7,
  }));

  for (const product of products) {
    entries.push({
      url: `${baseUrl}${getProductCanonicalPath(product)}`,
      lastModified: product.created_at ? new Date(product.created_at) : new Date(),
      changeFrequency: 'weekly',
      priority: 0.8,
    });
  }

  return entries;
}
