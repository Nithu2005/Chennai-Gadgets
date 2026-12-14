'use client';

import React, { useCallback, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Check, ShoppingCart } from 'lucide-react';
import { WhatsAppIcon } from '@/components/StoreLogo';
import { useCart } from '@/context/CartContext';
import { useWhatsAppLink } from '@/hooks/useWhatsAppLink';
import { calculateDiscountPercent, formatINR } from '@/lib/format';
import {
  buildProductShareUrl,
  buildSingleProductWhatsAppMessage,
} from '@/lib/whatsapp';
import type { Product } from '@/types/product';

/**
 * Public product card — clean white square image (object-contain), title,
 * INR price (+ optional MRP/discount), and equal-sized "Add to Cart" & "Buy Now" buttons.
 * "Buy Now" is a plain `<a href="...">` computed on client for instant native navigation.
 */
export function ProductCard({ product }: { product: Product }) {
  const { addItem } = useCart();
  const [justAdded, setJustAdded] = useState(false);

  const buildMessage = useCallback(
    (origin: string) =>
      buildSingleProductWhatsAppMessage(
        product,
        1,
        buildProductShareUrl(product.id, origin)
      ),
    [product]
  );

  const { href: buyNowHref, isMobile } = useWhatsAppLink(buildMessage);

  const discountPct = calculateDiscountPercent(product.price, product.mrp);
  const productHref = `/product/${product.id}`;

  const handleAddToCart = () => {
    if (!product.in_stock) return;
    addItem(product, 1);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1400);
  };

  return (
    <article className="group flex flex-col rounded-2xl border border-slate-100 bg-white p-3 sm:p-4 shadow-sm hover:shadow-md transition-all duration-200">
      <Link
        href={productHref}
        className="relative aspect-square w-full overflow-hidden rounded-xl bg-white border border-slate-100/80 mb-3 p-2"
      >
        <Image
          src={product.image_url}
          alt={product.name}
          fill
          loading="lazy"
          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
          className="object-contain p-1.5 transition-transform duration-300 group-hover:scale-105"
        />
        {!product.in_stock && (
          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-bold">
            Out of Stock
          </span>
        )}
        {product.in_stock && discountPct && (
          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold">
            {discountPct}% OFF
          </span>
        )}
      </Link>

      <div className="flex-1 flex flex-col">
        <Link
          href={productHref}
          className="text-xs sm:text-[15px] font-semibold text-[#0A2558] line-clamp-2 min-h-[2.25rem] sm:min-h-[2.6rem] leading-snug hover:text-[#0D5BC6] transition-colors"
        >
          {product.name}
        </Link>

        <div className="mt-1.5 flex items-baseline gap-1.5 flex-wrap">
          <span className="text-base sm:text-lg font-extrabold text-[#0D5BC6]">
            {formatINR(product.price)}
          </span>
          {discountPct && product.mrp && (
            <span className="text-xs text-slate-400 line-through">
              {formatINR(product.mrp)}
            </span>
          )}
        </div>

        {/* Equal-sized Add to Cart & plain <a> Buy Now */}
        <div className="mt-auto pt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            disabled={!product.in_stock}
            onClick={handleAddToCart}
            className={`h-10 w-full inline-flex items-center justify-center gap-1.5 px-2.5 rounded-lg text-xs font-bold transition-colors ${
              !product.in_stock
                ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                : justAdded
                  ? 'bg-emerald-600 text-white'
                  : 'bg-[#0D5BC6] hover:bg-[#0A4AA3] text-white'
            }`}
          >
            {!product.in_stock ? (
              <span>Out of Stock</span>
            ) : justAdded ? (
              <>
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>Added</span>
              </>
            ) : (
              <>
                <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
                <span>Add to Cart</span>
              </>
            )}
          </button>

          {product.in_stock ? (
            <a
              href={buyNowHref}
              target={isMobile ? undefined : '_blank'}
              rel={isMobile ? undefined : 'noopener noreferrer'}
              className="h-10 w-full inline-flex items-center justify-center gap-1.5 px-2.5 rounded-lg bg-[#25D366] hover:bg-[#1EBE5D] text-white text-xs font-bold transition-colors"
            >
              <WhatsAppIcon className="w-3.5 h-3.5 shrink-0" />
              <span>Buy Now</span>
            </a>
          ) : (
            <Link
              href={productHref}
              className="h-10 w-full inline-flex items-center justify-center px-2.5 rounded-lg border border-slate-200 text-[#0A2558] text-xs font-bold hover:bg-slate-50 transition-colors"
            >
              View Details
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
