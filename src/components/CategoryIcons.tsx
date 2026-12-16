import Image from 'next/image';
import type { ProductCategory } from '@/types/product';

export const DEFAULT_CATEGORY_IMAGES: Record<ProductCategory, string> = {
  "Men's Watches": '/images/categories/men-watches.jpg',
  "Women's Watches": '/images/categories/women-watches.jpg',
  'Smart Watches': '/images/categories/smart-watches.jpg',
  Earbuds: '/images/categories/earbuds.jpg',
  Headphones: '/images/categories/headphones.jpg',
  Accessories: '/images/categories/accessories.jpg',
  'Home Gadgets': '/images/categories/home-gadgets.jpg',
};

/**
 * Displays the real studio category image (or owner-uploaded custom override)
 * so customers recognize every category at a glance without reading.
 */
export function CategoryVisual({
  category,
  customImageUrl,
  className = 'w-16 h-16',
}: {
  category: ProductCategory;
  customImageUrl?: string;
  className?: string;
}) {
  const imageSrc = customImageUrl?.trim() || DEFAULT_CATEGORY_IMAGES[category];

  return (
    <div
      className={`relative ${className} rounded-xl bg-white border border-[#DCEBFF] shadow-2xs overflow-hidden shrink-0`}
    >
      <Image
        src={imageSrc}
        alt={category}
        fill
        quality={90}
        sizes="96px"
        className="object-contain p-1 transition-transform duration-200 group-hover:scale-105"
      />
    </div>
  );
}

export const CategoryIcon = CategoryVisual;
