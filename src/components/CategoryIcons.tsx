'use client';

import React, { useState } from 'react';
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
  "Men's Watches": '/categories/men-watches.webp?v=4',
  "Women's Watches": '/categories/women-watches.webp?v=4',
  'Smart Watches': '/categories/smart-watches.webp?v=4',
  'Earbuds & Headphones': '/categories/earbuds-headphones.webp?v=4',
  Earbuds: '/categories/earbuds-headphones.webp?v=4',
  Headphones: '/categories/earbuds-headphones.webp?v=4',
  Accessories: '/categories/accessories.webp?v=4',
  'Home Gadgets': '/categories/home-gadgets.webp?v=4',
};

const FALLBACK_CATEGORY_JPEG: Record<DisplayCategory, string> = {
  "Men's Watches": '/categories/men-watches.jpg?v=4',
  "Women's Watches": '/categories/women-watches.jpg?v=4',
  'Smart Watches': '/categories/smart-watches.jpg?v=4',
  'Earbuds & Headphones': '/categories/earbuds-headphones.jpg?v=4',
  Earbuds: '/categories/earbuds-headphones.jpg?v=4',
  Headphones: '/categories/earbuds-headphones.jpg?v=4',
  Accessories: '/categories/accessories.jpg?v=4',
  'Home Gadgets': '/categories/home-gadgets.jpg?v=4',
};

export const CATEGORY_ALT_TEXT: Record<DisplayCategory, string> = {
  "Men's Watches": "Men's silver skeleton watch with blue dial",
  "Women's Watches": "Women's slim rose gold analog watch with crystal dial",
  'Smart Watches': 'Smartwatch with lit display screen and black strap',
  'Earbuds & Headphones': 'Black over-ear headphones with black wireless earbuds case',
  Earbuds: 'Wireless earbuds with charging case',
  Headphones: 'Over-ear wireless headphones',
  Accessories: 'Magnetic power bank, braided USB-C cable, and white wall charger',
  'Home Gadgets': 'Warm globe bedside table lamp and beige smart speaker',
};

/**
 * Displays the cropped 800x800 zoomed-in category product photo inside a 14px-radius square box:
 * - Mobile (360px): ~100px square (full tile width minus 8px padding)
 * - Tablet: ~130px square
 * - Desktop: ~160px square
 */
export function CategoryVisual({
  category,
  customImageUrl,
  className = 'w-full md:max-w-[130px] lg:max-w-[160px] mx-auto aspect-square',
  variant = 'square',
}: {
  category: DisplayCategory;
  customImageUrl?: string;
  className?: string;
  variant?: 'square' | 'circle' | 'rounded';
}) {
  const primarySrc = customImageUrl?.trim() || DEFAULT_CATEGORY_IMAGES[category];
  const [src, setSrc] = useState(primarySrc);

  React.useEffect(() => {
    setSrc(customImageUrl?.trim() || DEFAULT_CATEGORY_IMAGES[category]);
  }, [customImageUrl, category]);

  const shapeClass =
    variant === 'circle'
      ? 'rounded-full bg-[#FDF3EE]'
      : 'rounded-[14px] bg-[#FDF3EE]';

  return (
    <div
      className={`${className} ${shapeClass} shrink-0 flex items-center justify-center overflow-hidden`}
    >
      <div className="relative w-full h-full">
        <Image
          src={src}
          alt={CATEGORY_ALT_TEXT[category] || category}
          fill
          quality={90}
          sizes="(max-width: 767px) 104px, (max-width: 1023px) 130px, 160px"
          onError={() => {
            const fallback = FALLBACK_CATEGORY_JPEG[category];
            if (src !== fallback) setSrc(fallback);
          }}
          className="object-cover transition-transform duration-200 group-hover:scale-105"
        />
      </div>
    </div>
  );
}

export const CategoryIcon = CategoryVisual;
