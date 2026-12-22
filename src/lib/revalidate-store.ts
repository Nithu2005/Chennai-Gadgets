import { revalidatePath } from 'next/cache';

/**
 * Revalidate all public storefront pages after any owner product/settings mutation.
 */
export function revalidateStorefrontPages(productIds: string[] = []) {
  const paths = [
    '/',
    '/new-arrivals',
    '/shop',
    '/watches',
    '/all-watches',
    '/men-watches',
    '/women-watches',
    '/smart-watches',
    '/earbuds-headphones',
    '/earbuds',
    '/headphones',
    '/accessories',
    '/home-gadgets',
    '/sitemap.xml',
    ...productIds.map((id) => `/product/${id}`),
  ];
  for (const p of paths) {
    try {
      revalidatePath(p);
    } catch {
      // Ignore outside Next.js request lifecycle (e.g. unit tests)
    }
  }
}
