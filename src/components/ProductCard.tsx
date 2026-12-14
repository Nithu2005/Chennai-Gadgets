'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Check, ShoppingCart } from 'lucide-react';
import { useCart } from '@/context/CartContext';
import { formatINR } from '@/lib/format';
import type { Product } from '@/types/product';

/**
 * Public product card — displays product image, title, INR price,
 * and Add to Cart action. Contains zero management/admin buttons.
 */
export function ProductCard({ product }: { product: Product }) {
  const { addItem } = useCart();
  const [justAdded, setJustAdded] = useState(false);

  const handleAddToCart = () => {
    if (!product.in_stock) return;
    addItem(product, 1);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1400);
  };

  return (
    <article className="group flex flex-col rounded-2xl border border-slate-100 bg-white p-3 sm:p-4 shadow-sm hover:shadow-md transition-all duration-200">
      <Link
        href={`/products/${product.id}`}
        className="relative aspect-square w-full overflow-hidden rounded-xl bg-[#F7FAFF] mb-3"
      >
        <Image
          src={product.image_url}
          alt={product.name}
          fill
          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
          className="object-cover transition-transform duration-300 group-hover:scale-105"
        />
        {!product.in_stock && (
          <span className="absolute top-2 left-2 px-2.5 py-1 rounded-full bg-slate-900/80 text-white text-[11px] font-semibold">
            Out of Stock
          </span>
        )}
      </Link>

      <div className="flex-1 flex flex-col">
        <Link
          href={`/products/${product.id}`}
          className="text-sm sm:text-[15px] font-semibold text-[#0A2558] line-clamp-2 leading-snug hover:text-[#0D5BC6] transition-colors"
        >
          {product.name}
        </Link>

        <p className="mt-1.5 text-base sm:text-lg font-extrabold text-[#0D5BC6]">
          {formatINR(product.price)}
        </p>

        <button
          type="button"
          disabled={!product.in_stock}
          onClick={handleAddToCart}
          className={`mt-3 w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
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
              <Check className="w-4 h-4 shrink-0" />
              <span>Added!</span>
            </>
          ) : (
            <>
              <ShoppingCart className="w-4 h-4 shrink-0" />
              <span>Add to Cart</span>
            </>
          )}
        </button>
      </div>
    </article>
  );
}
