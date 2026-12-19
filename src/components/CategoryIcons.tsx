import Image from 'next/image';
import type { ProductCategory } from '@/types/product';

export type DisplayCategory = ProductCategory | 'Earbuds & Headphones';

export const STOREFRONT_DISPLAY_CATEGORIES: readonly DisplayCategory[] = [
  "Men's Watches",
  "Women's Watches",
  'Smart Watches',
  'Earbuds & Headphones',
  'Accessories',
  'Home Gadgets',
] as const;

export const DEFAULT_CATEGORY_IMAGES: Record<DisplayCategory, string> = {
  "Men's Watches": '/images/categories/men-watches.jpg',
  "Women's Watches": '/images/categories/women-watches.jpg',
  'Smart Watches': '/images/categories/smart-watches.jpg',
  'Earbuds & Headphones': '/images/categories/earbuds-headphones.jpg',
  Earbuds: '/images/categories/earbuds.jpg',
  Headphones: '/images/categories/headphones.jpg',
  Accessories: '/images/categories/accessories.jpg',
  'Home Gadgets': '/images/categories/home-gadgets.jpg',
};

/**
 * Displays the category visual inside a prominent white circle:
 * - Mobile: 84px box (~78% of tile width) with 6px padding (~72px artwork, ~86%)
 * - Tablet (md): 96px box (~82px artwork)
 * - Desktop (lg): 112px box (~96px artwork)
 */
export function CategoryVisual({
  category,
  customImageUrl,
  className = 'w-[84px] h-[84px] md:w-24 md:h-24 lg:w-28 lg:h-28',
  variant = 'circle',
}: {
  category: DisplayCategory;
  customImageUrl?: string;
  className?: string;
  variant?: 'circle' | 'rounded';
}) {
  const imageSrc = customImageUrl?.trim() || DEFAULT_CATEGORY_IMAGES[category];
  const shapeClass =
    variant === 'circle'
      ? 'rounded-full bg-white p-[5px] md:p-[7px] lg:p-2 border border-[#F0D5CB]/80 shadow-2xs'
      : 'rounded-xl bg-white p-1.5 border border-rg-border shadow-2xs';

  return (
    <div
      className={`${className} ${shapeClass} shrink-0 flex items-center justify-center overflow-hidden`}
    >
      <div className="relative w-full h-full">
        <Image
          src={imageSrc}
          alt={category}
          fill
          quality={90}
          sizes="(max-width: 767px) 160px, (max-width: 1023px) 192px, 240px"
          className="object-contain transition-transform duration-200 group-hover:scale-105"
        />
      </div>
    </div>
  );
}

export const CategoryIcon = CategoryVisual;
