'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Pause, Play, Sparkles } from 'lucide-react';
import { ProductCardMedia } from '@/components/ProductCard';
import { usePreservedRowScroll } from '@/hooks/usePreservedRowScroll';
import { calculateDiscountPercent, formatINR } from '@/lib/format';
import { getProductCanonicalPath } from '@/lib/validation/product';
import type { Product } from '@/types/product';

interface NewArrivalsCarouselProps {
  products: Product[];
}

const SCROLL_SPEED_PX_PER_SEC = 40;

export function NewArrivalsCarousel({ products }: NewArrivalsCarouselProps) {
  const [userPaused, setUserPaused] = useState(false);
  const [repeatCount, setRepeatCount] = useState(2);

  // Ref-backed float accumulator prevents Android/iOS integer scrollLeft rounding stalls
  const floatPosRef = useRef(0);
  const singleSetWidthRef = useRef(0);
  const interactionPausedRef = useRef(false);
  const manualPausedRef = useRef(false);
  manualPausedRef.current = userPaused;
  const isProgrammaticScrollRef = useRef(false);
  const lastTouchTsRef = useRef(0);
  const resumeTimerRef = useRef<number | null>(null);
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const dragBlockedRef = useRef(false);

  const clearResumeTimer = useCallback(() => {
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
  }, []);

  const scheduleResume = useCallback(
    (delayMs = 1500) => {
      interactionPausedRef.current = true;
      clearResumeTimer();
      resumeTimerRef.current = window.setTimeout(() => {
        interactionPausedRef.current = false;
        resumeTimerRef.current = null;
      }, delayMs);
    },
    [clearResumeTimer]
  );

  const {
    rowRef: scrollRef,
    handleRowClickCapture,
    handleRowImageLoadCapture,
  } = usePreservedRowScroll('new-arrivals', {
    itemCount: products.length,
    onRestored: () => {
      if (scrollRef.current) {
        floatPosRef.current = scrollRef.current.scrollLeft;
      }
      scheduleResume(1500);
    },
  });

  // Measure container & repeat items so track is at least 2x container width (even with 3-4 products)
  const measureGeometry = useCallback(() => {
    const el = scrollRef.current;
    if (!el || products.length === 0) return;
    const isDesktop = window.innerWidth >= 640;
    const cardW = isDesktop ? 220 : 160;
    const gap = isDesktop ? 16 : 12;
    const estimatedSingleSet = products.length * (cardW + gap);
    const neededRepeats = Math.max(
      2,
      Math.ceil((el.clientWidth * 2.2) / Math.max(1, estimatedSingleSet)) + 1
    );
    if (neededRepeats !== repeatCount) {
      setRepeatCount(neededRepeats);
    }
    const measuredSingleSet =
      el.scrollWidth > 0 && repeatCount > 0
        ? el.scrollWidth / repeatCount
        : estimatedSingleSet;
    singleSetWidthRef.current = measuredSingleSet;
  }, [products.length, repeatCount, scrollRef]);

  useEffect(() => {
    measureGeometry();
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measureGeometry());
    ro.observe(el);
    return () => ro.disconnect();
  }, [measureGeometry, scrollRef]);

  // Continuous seamless right-to-left requestAnimationFrame auto-scroll
  useEffect(() => {
    if (products.length === 0) return;

    const el = scrollRef.current;
    if (el) {
      floatPosRef.current = el.scrollLeft;
    }

    let rafId = 0;
    let lastTs = performance.now();

    const step = (ts: number) => {
      const container = scrollRef.current;
      const dt = Math.min(64, Math.max(0, ts - lastTs));
      lastTs = ts;

      if (
        container &&
        !document.hidden &&
        !manualPausedRef.current &&
        !interactionPausedRef.current
      ) {
        const singleSetW = singleSetWidthRef.current;
        if (singleSetW > 0) {
          floatPosRef.current += (SCROLL_SPEED_PX_PER_SEC * dt) / 1000;
          if (floatPosRef.current >= singleSetW) {
            floatPosRef.current %= singleSetW;
          }
          isProgrammaticScrollRef.current = true;
          container.scrollLeft = floatPosRef.current;
          window.requestAnimationFrame(() => {
            isProgrammaticScrollRef.current = false;
          });
        }
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [products.length, scrollRef]);

  // Visibility & bfcache return guarantees
  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;

    const onVisibility = () => {
      clearResumeTimer();
      interactionPausedRef.current = document.hidden;
    };
    const onPageShow = () => {
      clearResumeTimer();
      interactionPausedRef.current = false;
      if (scrollRef.current) {
        floatPosRef.current = scrollRef.current.scrollLeft;
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      clearResumeTimer();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, [clearResumeTimer, scrollRef]);

  const trackItems = useMemo(() => {
    if (products.length === 0) return [];
    const repeated: Product[] = [];
    for (let r = 0; r < repeatCount; r++) {
      repeated.push(...products);
    }
    return repeated;
  }, [products, repeatCount]);

  if (products.length === 0) return null;

  const scrollByAmount = (delta: number) => {
    const el = scrollRef.current;
    if (!el) return;
    scheduleResume(1500);
    el.scrollBy({ left: delta, behavior: 'smooth' });
  };

  return (
    <section
      aria-label="New Arrivals"
      className="space-y-4"
      onPointerEnter={(e) => {
        if (e.pointerType !== 'mouse') return;
        if (Date.now() - lastTouchTsRef.current < 900) return;
        clearResumeTimer();
        interactionPausedRef.current = true;
      }}
      onPointerLeave={(e) => {
        if (e.pointerType !== 'mouse') return;
        scheduleResume(1500);
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-xl bg-rg-tile text-rg-badge flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </span>
          <div>
            <h2 className="font-heading text-lg sm:text-2xl font-bold text-rg-rosewood leading-tight">
              New Arrivals
            </h2>
            <p className="text-xs sm:text-sm text-rg-muted-blush">
              Latest watches &amp; gadgets just landed
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              clearResumeTimer();
              interactionPausedRef.current = false;
              setUserPaused((p) => !p);
            }}
            aria-label={
              userPaused ? 'Play new arrivals marquee' : 'Pause new arrivals marquee'
            }
            title={userPaused ? 'Play' : 'Pause'}
            className="flex w-8 h-8 rounded-full border border-rg-border bg-white items-center justify-center hover:bg-rg-tile text-rg-rosewood"
          >
            {userPaused ? (
              <Play className="w-3.5 h-3.5 fill-current" />
            ) : (
              <Pause className="w-3.5 h-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={() => scrollByAmount(-240)}
            aria-label="Scroll new arrivals left"
            className="hidden sm:flex w-9 h-9 rounded-full border border-rg-border bg-white items-center justify-center hover:bg-rg-tile text-rg-rosewood"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollByAmount(240)}
            aria-label="Scroll new arrivals right"
            className="hidden sm:flex w-9 h-9 rounded-full border border-rg-border bg-white items-center justify-center hover:bg-rg-tile text-rg-rosewood"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <Link
            href="/new-arrivals"
            className="text-xs sm:text-sm font-bold text-rg-accent hover:underline whitespace-nowrap ml-1"
          >
            View All →
          </Link>
        </div>
      </div>

      <div
        ref={scrollRef}
        onPointerDown={(e) => {
          pointerStartRef.current = { x: e.clientX, y: e.clientY };
          dragBlockedRef.current = false;
          scheduleResume(2500);
        }}
        onPointerMove={(e) => {
          if (!pointerStartRef.current) return;
          const dx = Math.abs(e.clientX - pointerStartRef.current.x);
          const dy = Math.abs(e.clientY - pointerStartRef.current.y);
          if (dx > 8 || dy > 8) {
            dragBlockedRef.current = true;
          }
        }}
        onPointerUp={() => {
          pointerStartRef.current = null;
          scheduleResume(1500);
        }}
        onPointerCancel={() => {
          pointerStartRef.current = null;
          dragBlockedRef.current = false;
        }}
        onClickCapture={(e) => {
          if (dragBlockedRef.current) {
            e.preventDefault();
            e.stopPropagation();
            dragBlockedRef.current = false;
            return;
          }
          handleRowClickCapture(e);
        }}
        onLoadCapture={() => {
          measureGeometry();
          handleRowImageLoadCapture();
        }}
        onScroll={() => {
          if (isProgrammaticScrollRef.current || !scrollRef.current) return;
          const singleSetW = singleSetWidthRef.current;
          floatPosRef.current =
            singleSetW > 0
              ? scrollRef.current.scrollLeft % singleSetW
              : scrollRef.current.scrollLeft;
          scheduleResume(1500);
        }}
        onTouchStart={() => {
          lastTouchTsRef.current = Date.now();
          scheduleResume(3500);
        }}
        onTouchEnd={() => {
          lastTouchTsRef.current = Date.now();
          scheduleResume(1500);
        }}
        className="flex gap-3 sm:gap-4 overflow-x-auto pb-2 no-scrollbar"
      >
        {trackItems.map((product, idx) => {
          const isClone = idx >= products.length;
          const images = Array.from(
            new Set(
              (product.images && product.images.length > 0
                ? product.images
                : [product.image_url, ...(product.extra_images ?? [])]
              ).filter(Boolean)
            )
          ).slice(0, 5);
          const discountPct = calculateDiscountPercent(product.price, product.mrp);
          const href = getProductCanonicalPath(product) || `/product/${product.id}`;

          return (
            <article
              key={`${product.id}-${idx}`}
              data-product-id={product.id}
              aria-hidden={isClone || undefined}
              className="group shrink-0 w-[160px] sm:w-[220px] rounded-2xl border border-rg-border bg-white p-2.5 sm:p-3 shadow-sm hover:shadow-md transition-all flex flex-col"
            >
              <ProductCardMedia
                images={images}
                alt={product.name}
                href={href}
                priority={idx < 2}
                linkTabIndex={isClone ? -1 : undefined}
                sizes="(max-width: 640px) 200px, 500px"
                className="mb-2"
                paddingClass="p-1"
                badges={
                  <>
                    <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full bg-rg-badge text-white text-[10px] font-extrabold tracking-wide shadow-xs z-10 pointer-events-none">
                      NEW
                    </span>
                    {discountPct && (
                      <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-full bg-rg-badge text-white text-[10px] font-bold z-10 pointer-events-none">
                        {discountPct}% OFF
                      </span>
                    )}
                  </>
                }
              />

              <Link
                href={href}
                tabIndex={isClone ? -1 : undefined}
                className="block flex-1 flex flex-col"
              >
                <h3 className="font-sans text-xs sm:text-sm font-bold text-rg-rosewood line-clamp-2 min-h-[2rem] sm:min-h-[2.5rem] leading-snug group-hover:text-rg-accent">
                  {product.name}
                </h3>

                <div className="mt-1.5 flex items-baseline gap-1.5 flex-wrap">
                  <span className="text-sm sm:text-base font-extrabold text-rg-accent">
                    {formatINR(product.price)}
                  </span>
                  {discountPct && product.mrp && (
                    <span className="text-[11px] text-rg-muted line-through">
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
