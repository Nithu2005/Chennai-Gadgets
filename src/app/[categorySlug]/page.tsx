import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CatalogListingClient } from '@/components/CatalogListingClient';
import {
  DEFAULT_CATEGORY_TREE,
  getCategoryTreeMatchNames,
} from '@/lib/categories';
import { fetchPublicProducts } from '@/lib/products';
import { fetchStoreSettings } from '@/lib/store-data';
import type { ProductCategory } from '@/types/product';

export const dynamic = 'force-dynamic';

interface CategoryRouteConfig {
  title: string;
  subtitle: string;
  breadcrumb: string;
  fixedCategory?: ProductCategory;
  allowedCategories?: string[];
  isAllWatches?: boolean;
  isAudioCombined?: boolean;
}

const ALL_WATCH_CATEGORIES = getCategoryTreeMatchNames('watches', DEFAULT_CATEGORY_TREE);
const AUDIO_COMBINED_CATEGORIES = getCategoryTreeMatchNames(
  'earbuds-headphones',
  DEFAULT_CATEGORY_TREE
);

const CATEGORY_ROUTE_MAP: Record<string, CategoryRouteConfig> = {
  'men-watches': {
    title: "Men's Watches",
    subtitle: 'Digital sports watches, stainless steel chronographs & everyday men timepieces.',
    breadcrumb: "Men's Watches",
    fixedCategory: "Men's Watches",
  },
  'women-watches': {
    title: "Women's Watches",
    subtitle: 'Rose gold vintage digital & stylish women wristwatches.',
    breadcrumb: "Women's Watches",
    fixedCategory: "Women's Watches",
  },
  watches: {
    title: 'All Watches',
    subtitle: "Explore Men's Watches, Women's Watches, Smart Watches & everyday timepieces.",
    breadcrumb: 'All Watches',
    allowedCategories: ALL_WATCH_CATEGORIES,
    isAllWatches: true,
  },
  'all-watches': {
    title: 'All Watches',
    subtitle: "Explore Men's Watches, Women's Watches, Smart Watches & everyday timepieces.",
    breadcrumb: 'All Watches',
    allowedCategories: ALL_WATCH_CATEGORIES,
    isAllWatches: true,
  },
  'smart-watches': {
    title: 'Smart Watches',
    subtitle: 'AMOLED displays, Bluetooth calling & fitness tracking smart watches.',
    breadcrumb: 'Smart Watches',
    fixedCategory: 'Smart Watches',
  },
  'earbuds-headphones': {
    title: 'Earbuds & Headphones',
    subtitle: 'True wireless earbuds, over-ear ANC headphones & crisp studio audio.',
    breadcrumb: 'Earbuds & Headphones',
    allowedCategories: AUDIO_COMBINED_CATEGORIES,
    isAudioCombined: true,
  },
  earbuds: {
    title: 'Wireless Earbuds',
    subtitle: 'True wireless earbuds with deep bass and long battery backup.',
    breadcrumb: 'Earbuds',
    fixedCategory: 'Earbuds',
  },
  headphones: {
    title: 'Headphones',
    subtitle: 'Over-ear wireless and ANC headphones for crisp studio audio.',
    breadcrumb: 'Headphones',
    fixedCategory: 'Headphones',
  },
  accessories: {
    title: 'Gadget Accessories',
    subtitle: 'Fast chargers, braided cables, adapters & everyday tech essentials.',
    breadcrumb: 'Accessories',
    fixedCategory: 'Accessories',
  },
  'home-gadgets': {
    title: 'Home Gadgets',
    subtitle: 'Smart LED desk lamps, wireless charging bases & home tech.',
    breadcrumb: 'Home Gadgets',
    fixedCategory: 'Home Gadgets',
  },
};

export async function generateMetadata({
  params,
}: {
  params: { categorySlug: string };
}): Promise<Metadata> {
  const cfg = CATEGORY_ROUTE_MAP[params.categorySlug];
  if (!cfg) return { title: 'Category Not Found' };
  return {
    title: cfg.title,
    description: cfg.subtitle,
  };
}

export default async function CategorySlugPage({
  params,
}: {
  params: { categorySlug: string };
}) {
  const cfg = CATEGORY_ROUTE_MAP[params.categorySlug];
  if (!cfg) {
    notFound();
  }

  const [{ products }, settings] = await Promise.all([
    fetchPublicProducts(),
    fetchStoreSettings(),
  ]);

  return (
    <CatalogListingClient
      title={cfg.title}
      subtitle={cfg.subtitle}
      breadcrumbLabel={cfg.breadcrumb}
      products={products}
      settings={settings}
      fixedCategory={cfg.fixedCategory}
      allowedCategories={cfg.allowedCategories}
      isAllWatches={cfg.isAllWatches}
      isAudioCombined={cfg.isAudioCombined}
    />
  );
}
