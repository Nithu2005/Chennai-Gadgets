'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Image, { type ImageLoader } from 'next/image';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { useInfiniteSlider } from '@/hooks/useInfiniteSlider';
import { getHeroSlideAsset } from '@/lib/heroSlides';
import type { HeroBanner } from '@/types/store';

const DEFAULT_HERO_TARGET = '#new-arrivals';

/**
 * Serves the 800x400 WebP for narrow mobile slots and the 1600x800 WebP
 * for high-DPR displays and desktop without server re-encoding delay.
 */
const heroSlideLoader: ImageLoader = ({ src, width }) => {
  const asset = getHeroSlideAsset(src);
  if (!asset) return src;
  return width <= 800 ? asset.webp800 : asset.webp1600;
};

export function HeroCarousel({ banners }: { banners: HeroBanner[] }) {
  const [userPaused, setUserPaused] = useState(false);

  const count = banners.length;
  const {
    trackItems,
    trackIndex,
    activeIndex,
    transitionEnabled,
    isLooping,
    stepNext,
    stepPrev,
    goTo,
    handleTransitionEnd,
  } = useInfiniteSlider(banners, 600);

  // Ref-backed state so ONE interval timer handles auto-scroll safely under Strict Mode
  const trackIndexRef = useRef(trackIndex);
  trackIndexRef.current = trackIndex;
  const interactionPausedRef = useRef(false);
  const manualPausedRef = useRef(false);
  manualPausedRef.current = userPaused;

  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const didSwipeRef = useRef(false);
  const lastTouchTsRef = useRef(0);
  const resumeTimerRef = useRef<number | null>(null);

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

  // Single 4-second auto-scroll timer (ignores prefers-reduced-motion; userPause controls motion)
  useEffect(() => {
    if (count <= 1) return;

    const intervalId = window.setInterval(() => {
      if (
        document.hidden ||
        manualPausedRef.current ||
        interactionPausedRef.current
      ) {
        return;
      }
      stepNext();
    }, 4000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [count, stepNext]);

  // Pause when tab is hidden and resume immediately when visible or on bfcache return
  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;

    const handleVisibility = () => {
      clearResumeTimer();
      interactionPausedRef.current = document.hidden;
    };

    const handlePageShow = () => {
      clearResumeTimer();
      interactionPausedRef.current = false;
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pageshow', handlePageShow);
    return () => {
      clearResumeTimer();
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, [clearResumeTimer]);

  if (count === 0) return null;

  const handleSlideClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    href: string
  ) => {
    if (didSwipeRef.current) {
      e.preventDefault();
      didSwipeRef.current = false;
      return;
    }
    if (href.startsWith('#')) {
      e.preventDefault();
      const target =
        document.getElementById(href.slice(1)) ||
        document.getElementById('new-arrivals') ||
        document.getElementById('products');
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <section
      aria-label="Featured Store Banners"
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
      onTouchStart={(e) => {
        lastTouchTsRef.current = Date.now();
        // Safety fallback resume timer in case touchend is swallowed by OS scroll
        scheduleResume(3500);
        didSwipeRef.current = false;
        const t = e.touches[0];
        if (t) touchStartRef.current = { x: t.clientX, y: t.clientY };
      }}
      onTouchEnd={(e) => {
        lastTouchTsRef.current = Date.now();
        const start = touchStartRef.current;
        touchStartRef.current = null;
        if (start && count > 1) {
          const t = e.changedTouches[0];
          const dx = t.clientX - start.x;
          const dy = t.clientY - start.y;
          if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
            didSwipeRef.current = true;
            if (dx < 0) stepNext();
            else stepPrev();
          }
        }
        scheduleResume(1500);
      }}
      className="w-full max-w-[1280px] mx-auto"
    >
      <h1 className="sr-only">
        Chennai Gadgets — Smart Living Starts Here. Best Gadgets. Best Prices.
      </h1>

      {/* Fixed 2:1 Frame: full image visible, identical edges across all 4 slides */}
      <div className="relative w-full aspect-[2/1] overflow-hidden rounded-[14px] md:rounded-[20px] shadow-md bg-rg-blush touch-pan-y">
        <div
          onTransitionEnd={handleTransitionEnd}
          className={`flex w-full h-full ${
            transitionEnabled
              ? 'transition-transform duration-[600ms] ease-in-out'
              : ''
          }`}
          style={{ transform: `translateX(-${trackIndex * 100}%)` }}
        >
          {trackItems.map((slide, idx) => {
            const realIdx = isLooping ? (idx - 1 + count) % count : idx;
            const slideAsset = getHeroSlideAsset(slide.image_url);
            const isFirstRealSlide =
              realIdx === 0 && (!isLooping || idx === 1);
            const href = slide.cta_href?.trim() || DEFAULT_HERO_TARGET;
            const altText = slideAsset?.alt || slide.title;

            const imageEl = (
              <Image
                src={slide.image_url}
                alt={altText}
                fill
                loader={slideAsset ? heroSlideLoader : undefined}
                sizes="(max-width: 767px) calc(100vw - 24px), 1280px"
                quality={90}
                priority={isFirstRealSlide}
                fetchPriority={isFirstRealSlide ? 'high' : undefined}
                loading={isFirstRealSlide ? undefined : 'lazy'}
                placeholder={slideAsset?.blurDataURL ? 'blur' : 'empty'}
                blurDataURL={slideAsset?.blurDataURL}
                className="w-full h-full object-contain object-center"
              />
            );

            return href.startsWith('#') ? (
              <a
                key={`${slide.id}-${idx}`}
                href={href}
                onClick={(e) => handleSlideClick(e, href)}
                aria-label={altText}
                className="relative min-w-full w-full h-full aspect-[2/1] shrink-0 block"
              >
                {imageEl}
              </a>
            ) : (
              <Link
                key={`${slide.id}-${idx}`}
                href={href}
                onClick={(e) => handleSlideClick(e, href)}
                aria-label={altText}
                className="relative min-w-full w-full h-full aspect-[2/1] shrink-0 block"
              >
                {imageEl}
              </Link>
            );
          })}
        </div>

        {/* Desktop Semi-Transparent Edge Arrows (44px tap target, hidden on mobile) */}
        {isLooping && (
          <>
            <button
              type="button"
              onClick={() => {
                scheduleResume(1500);
                stepPrev();
              }}
              aria-label="Previous banner"
              className="hidden md:flex absolute left-2.5 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/55 hover:bg-white/85 backdrop-blur-xs text-rg-rosewood border border-white/50 items-center justify-center shadow-sm z-10 transition-colors"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => {
                scheduleResume(1500);
                stepNext();
              }}
              aria-label="Next banner"
              className="hidden md:flex absolute right-2.5 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/55 hover:bg-white/85 backdrop-blur-xs text-rg-rosewood border border-white/50 items-center justify-center shadow-sm z-10 transition-colors"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}
      </div>

      {/* Dots & Pause/Play Accessibility Control Below Frame */}
      {count > 1 && (
        <div
          className="mt-3 flex items-center justify-center gap-2.5"
          aria-label="Hero banner controls"
        >
          <div className="flex items-center gap-2" aria-label="Slide indicators">
            {banners.map((slide, idx) => (
              <button
                key={`dot-${slide.id}-${idx}`}
                type="button"
                onClick={() => {
                  scheduleResume(1500);
                  goTo(idx);
                }}
                aria-label={`Go to banner ${idx + 1}`}
                aria-current={idx === activeIndex ? 'true' : undefined}
                className={`h-2.5 rounded-full transition-all ${
                  idx === activeIndex
                    ? 'w-7 bg-rg-accent'
                    : 'w-2.5 bg-rg-accent/30 hover:bg-rg-accent/55'
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              clearResumeTimer();
              interactionPausedRef.current = false;
              setUserPaused((p) => !p);
            }}
            aria-label={
              userPaused ? 'Play hero slideshow' : 'Pause hero slideshow'
            }
            title={userPaused ? 'Play' : 'Pause'}
            className="inline-flex items-center justify-center w-7 h-7 rounded-full border border-rg-border bg-white text-rg-rosewood hover:bg-rg-tile transition-colors"
          >
            {userPaused ? (
              <Play className="w-3 h-3 fill-current" />
            ) : (
              <Pause className="w-3 h-3" />
            )}
          </button>
        </div>
      )}
    </section>
  );
}
