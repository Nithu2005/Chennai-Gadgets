'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { ProductCardMedia } from '@/components/ProductCard';
import { calculateDiscountPercent, formatINR } from '@/lib/format';
import { getProductCanonicalPath } from '@/lib/validation/product';
import type { Product } from '@/types/product';

interface NewArrivalsCarouselProps {
  products: Product[];
}

export function NewArrivalsCarousel({ products }: NewArrivalsCarouselProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const resumeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  // Continuous right-to-left smooth auto-scroll (~40px/s) on cloned items
  useEffect(() => {
    if (reducedMotion || paused || products.length <= 1) return;

    let rafId = 0;
    let lastTs = performance.now();

    const step = (ts: number) => {
      const el = scrollRef.current;
      if (el) {
        const dt = Math.min(50, ts - lastTs);
        lastTs = ts;
        el.scrollLeft += dt * 0.04;
        const halfWidth = el.scrollWidth / 2;
        if (halfWidth > 0 && el.scrollLeft >= halfWidth) {
          el.scrollLeft -= halfWidth;
        }
      }
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [paused, reducedMotion, products.length]);

  useEffect(() => {
    return () => {
      if (resumeTimerRef.current) window.clearTimeout(resumeTimerRef.current);
    };
  }, []);

  if (products.length === 0) return null;

  const pauseAndResumeAfter = (delayMs = 1500) => {
    setPaused(true);
    if (resumeTimerRef.current) window.clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = window.setTimeout(() => setPaused(false), delayMs);
  };

  const scrollByAmount = (delta: number) => {
    pauseAndResumeAfter(1500);
    scrollRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  };

  // Clone items so seamless infinite scrolling never jumps
  const trackItems =
    !reducedMotion && products.length > 1
      ? [...products, ...products]
      : products;

  return (
    <section
      aria-label="New Arrivals"
      className="space-y-4"
      onMouseEnter={() => {
        if (resumeTimerRef.current) window.clearTimeout(resumeTimerRef.current);
        setPaused(true);
      }}
      onMouseLeave={() => pauseAndResumeAfter(1500)}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </span>
          <div>
            <h2 className="text-lg sm:text-2xl font-extrabold text-[#0A2558] leading-tight">
              New Arrivals
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              Latest watches &amp; gadgets just landed
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => scrollByAmount(-240)}
            aria-label="Scroll new arrivals left"
            className="hidden sm:flex w-9 h-9 rounded-full border border-slate-200 items-center justify-center hover:bg-[#EEF4FF] text-[#0A2558]"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollByAmount(240)}
            aria-label="Scroll new arrivals right"
            className="hidden sm:flex w-9 h-9 rounded-full border border-slate-200 items-center justify-center hover:bg-[#EEF4FF] text-[#0A2558]"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <Link
            href="/new-arrivals"
            className="text-xs sm:text-sm font-bold text-[#0D5BC6] hover:underline whitespace-nowrap ml-1"
          >
            View All →
          </Link>
        </div>
      </div>

      <div
        ref={scrollRef}
        onTouchStart={() => {
          if (resumeTimerRef.current) window.clearTimeout(resumeTimerRef.current);
          setPaused(true);
        }}
        onTouchEnd={() => pauseAndResumeAfter(1500)}
        onPointerDown={() => {
          if (resumeTimerRef.current) window.clearTimeout(resumeTimerRef.current);
          setPaused(true);
        }}
        onPointerUp={() => pauseAndResumeAfter(1500)}
        className="flex gap-3 sm:gap-4 overflow-x-auto pb-2 no-scrollbar"
      >
        {trackItems.map((product, idx) => {
          const images = Array.from(
            new Set(
              (product.images && product.images.length > 0
                ? product.images
                : [product.image_url, ...(product.extra_images ?? [])]
              ).filter(Boolean)
            )
          ).slice(0, 5);
          const discountPct = calculateDiscountPercent(product.price, product.mrp);
          const href = getProductCanonicalPath(product);

          return (
            <article
              key={`${product.id}-${idx}`}
              className="group shrink-0 w-[160px] sm:w-[220px] rounded-2xl border border-slate-100 bg-white p-2.5 sm:p-3 shadow-sm hover:shadow-md transition-all flex flex-col"
            >
              <ProductCardMedia
                images={images}
                alt={product.name}
                href={href}
                priority={idx < 2}
                sizes="(max-width: 640px) 160px, 220px"
                className="mb-2"
                paddingClass="p-1"
                badges={
                  <>
                    <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-extrabold tracking-wide shadow-xs z-10 pointer-events-none">
                      NEW
                    </span>
                    {discountPct && (
                      <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold z-10 pointer-events-none">
                        {discountPct}% OFF
                      </span>
                    )}
                  </>
                }
              />

              <Link href={href} className="block flex-1 flex flex-col">
                <h3 className="text-xs sm:text-sm font-bold text-[#0A2558] line-clamp-2 min-h-[2rem] sm:min-h-[2.5rem] leading-snug group-hover:text-[#0D5BC6]">
                  {product.name}
                </h3>

                <div className="mt-1.5 flex items-baseline gap-1.5 flex-wrap">
                  <span className="text-sm sm:text-base font-extrabold text-[#0D5BC6]">
                    {formatINR(product.price)}
                  </span>
                  {discountPct && product.mrp && (
                    <span className="text-[11px] text-slate-400 line-through">
                      {formatINR(product.mrp)}
                    </span>
                  )}
                </div>
              </Link>
            </article>
          );
        })}
      </div>
    </section>
  );
}
