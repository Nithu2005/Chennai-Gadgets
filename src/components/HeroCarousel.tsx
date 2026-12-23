'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { useInfiniteSlider } from '@/hooks/useInfiniteSlider';
import { getHeroSlideAsset } from '@/lib/heroSlides';
import { SITE_CONFIG } from '@/lib/siteConfig';
import type { HeroBanner } from '@/types/store';

const DEFAULT_HERO_TARGET = '#new-arrivals';
const HOLD_DURATION_MS = 4000;
const SLIDE_TRANSITION_MS = 600;
const AUTO_STEP_INTERVAL_MS = HOLD_DURATION_MS + SLIDE_TRANSITION_MS;

export function HeroCarousel({ banners }: { banners: HeroBanner[] }) {
  const [userPaused, setUserPaused] = useState(false);
  const [hoverPaused, setHoverPaused] = useState(false);
  const [touchPaused, setTouchPaused] = useState(false);
  const [tabHidden, setTabHidden] = useState(false);
  const [restartTick, setRestartTick] = useState(0);
  const [firstLoaded, setFirstLoaded] = useState(false);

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
  } = useInfiniteSlider(banners, SLIDE_TRANSITION_MS);

  const trackIndexRef = useRef(trackIndex);
  trackIndexRef.current = trackIndex;
  const stepNextRef = useRef(stepNext);
  stepNextRef.current = stepNext;

  const autoTimerRef = useRef<number | null>(null);
  const touchSafetyRef = useRef<number | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const didSwipeRef = useRef(false);
  const lastTouchTsRef = useRef(0);

  const clearAutoTimer = useCallback(() => {
    if (autoTimerRef.current !== null) {
      window.clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
  }, []);

  const resetHoldTimer = useCallback(() => {
    if (touchSafetyRef.current !== null) {
      window.clearTimeout(touchSafetyRef.current);
      touchSafetyRef.current = null;
    }
    setHoverPaused(false);
    setTouchPaused(false);
    setRestartTick((t) => t + 1);
  }, []);

  // Single chained setTimeout loop: 4s hold per banner + 600ms ease-in-out slide
  const isPaused =
    userPaused || hoverPaused || touchPaused || tabHidden || !isLooping;

  useEffect(() => {
    clearAutoTimer();
    if (isPaused) return;

    const scheduleNext = (delayMs: number) => {
      autoTimerRef.current = window.setTimeout(() => {
        stepNextRef.current();
        scheduleNext(AUTO_STEP_INTERVAL_MS);
      }, delayMs);
    };

    scheduleNext(HOLD_DURATION_MS);

    return () => {
      clearAutoTimer();
    };
  }, [isPaused, restartTick, clearAutoTimer]);

  // Pause while tab hidden, resume cleanly on visibilitychange / pageshow
  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;

    const onVisibility = () => {
      setTabHidden(document.hidden);
    };
    const onPageShow = () => {
      setTabHidden(false);
      resetHoldTimer();
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      if (touchSafetyRef.current !== null) {
        window.clearTimeout(touchSafetyRef.current);
      }
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, [resetHoldTimer]);

  if (count === 0) return null;

  const nextRealIndex = (activeIndex + 1) % count;

  const handleSlideClick = (e: React.MouseEvent, href: string) => {
    if (didSwipeRef.current) {
      e.preventDefault();
      didSwipeRef.current = false;
      return;
    }
    if (href.startsWith('#')) {
      e.preventDefault();
      const target = document.querySelector(href);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  return (
    <section
      aria-label="Featured Storefront Banners"
      className="w-full md:max-w-[1280px] md:mx-auto py-2 md:py-0 m-0 px-0"
    >
      <h1 className="sr-only">
        Chennai Gadgets — Smart Living Starts Here. Best Gadgets. Best Prices.
      </h1>

      {/* Gapless full-bleed viewport: 1:1 square (max 62svh) on mobile, 2:1 on tablet/desktop */}
      <div
        onPointerEnter={(e) => {
          if (e.pointerType !== 'mouse') return;
          if (Date.now() - lastTouchTsRef.current < 900) return;
          setHoverPaused(true);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType !== 'mouse') return;
          setHoverPaused(false);
          setRestartTick((t) => t + 1);
        }}
        onTouchStart={(e) => {
          lastTouchTsRef.current = Date.now();
          setTouchPaused(true);
          if (touchSafetyRef.current !== null) {
            window.clearTimeout(touchSafetyRef.current);
          }
          touchSafetyRef.current = window.setTimeout(() => {
            setTouchPaused(false);
            setRestartTick((t) => t + 1);
          }, 3500);
          didSwipeRef.current = false;
          const t = e.touches[0];
          if (t) touchStartRef.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          lastTouchTsRef.current = Date.now();
          const start = touchStartRef.current;
          touchStartRef.current = null;
          if (start && isLooping) {
            const t = e.changedTouches[0];
            const dx = t.clientX - start.x;
            const dy = t.clientY - start.y;
            if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
              didSwipeRef.current = true;
              if (dx < 0) stepNext();
              else stepPrev();
            }
          }
          resetHoldTimer();
        }}
        className="relative w-full aspect-square max-h-[62svh] md:max-h-none md:aspect-[2/1] overflow-hidden md:rounded-b-2xl m-0 p-0 touch-pan-y"
      >
        {/* Official round company logo badge on product banners (hidden on the dedicated brand logo slide) */}
        {!(
          banners[activeIndex]?.image_url?.includes('slide-5') ||
          banners[activeIndex]?.image_desktop?.includes('slide-5') ||
          banners[activeIndex]?.image_mobile_square?.includes('slide-5')
        ) && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-2.5 right-2.5 sm:top-4 sm:right-5 z-20 w-12 h-12 sm:w-14 sm:h-14 md:w-16 md:h-16 rounded-full bg-white/95 p-0.5 shadow-md ring-2 ring-[#E8B4A0]/90 overflow-hidden"
          >
            <Image
              src={SITE_CONFIG.logo.icon192}
              alt="Chennai Gadgets logo"
              width={128}
              height={128}
              priority
              sizes="(max-width: 639px) 48px, (max-width: 767px) 56px, 64px"
              className="w-full h-full rounded-full object-contain block"
            />
          </div>
        )}

        <div
          onTransitionEnd={handleTransitionEnd}
          className={`flex w-full h-full gap-0 m-0 p-0 ${
            transitionEnabled
              ? 'transition-transform duration-[600ms] ease-in-out'
              : ''
          }`}
          style={{
            transform: `translate3d(-${trackIndex * 100}%, 0, 0)`,
            willChange: 'transform',
          }}
        >
          {trackItems.map((slide, idx) => {
            const realIdx = isLooping ? (idx - 1 + count) % count : idx;
            const isClone =
              isLooping && (idx === 0 || idx === trackItems.length - 1);
            const isFirstRealSlide = !isClone && realIdx === 0;
            const isNextPreloadSlide =
              !isClone && realIdx === nextRealIndex && firstLoaded;
            const slideAsset = getHeroSlideAsset(
              slide.image_mobile_square || slide.image_url
            );
            const href = slide.cta_href?.trim() || DEFAULT_HERO_TARGET;
            const altText = slideAsset?.alt || slide.title;
            const desktopSrc =
              slideAsset?.desktopWebp || slide.image_desktop || slide.image_url;
            const mobileSrc =
              slideAsset?.squareWebp || slide.image_mobile_square || slide.image_url;
            const focalPos = slide.object_position?.trim() || '50% 45%';

            const pictureEl = (
              <picture className="block w-full h-full m-0 p-0">
                {slideAsset ? (
                  <>
                    <source
                      media="(min-width: 768px)"
                      type="image/webp"
                      srcSet={slideAsset.desktopWebp}
                      sizes="(min-width: 1280px) 1280px, 100vw"
                    />
                    <source
                      media="(min-width: 768px)"
                      type="image/jpeg"
                      srcSet={slideAsset.desktopJpg}
                      sizes="(min-width: 1280px) 1280px, 100vw"
                    />
                    <source
                      media="(max-width: 767px)"
                      type="image/webp"
                      srcSet={`${slideAsset.squareWebp720} 720w, ${slideAsset.squareWebp} ${slideAsset.squareWidth}w`}
                      sizes="100vw"
                    />
                    <source
                      media="(max-width: 767px)"
                      type="image/jpeg"
                      srcSet={`${slideAsset.squareJpg720} 720w, ${slideAsset.squareJpg} ${slideAsset.squareWidth}w`}
                      sizes="100vw"
                    />
                  </>
                ) : (
                  <>
                    <source
                      media="(min-width: 768px)"
                      srcSet={desktopSrc}
                      sizes="(min-width: 1280px) 1280px, 100vw"
                    />
                    <source
                      media="(max-width: 767px)"
                      srcSet={mobileSrc}
                      sizes="100vw"
                    />
                  </>
                )}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={desktopSrc}
                  alt={altText}
                  loading={
                    isFirstRealSlide || isNextPreloadSlide ? 'eager' : 'lazy'
                  }
                  fetchPriority={isFirstRealSlide ? 'high' : undefined}
                  decoding={isFirstRealSlide ? 'sync' : 'async'}
                  onLoad={
                    isFirstRealSlide ? () => setFirstLoaded(true) : undefined
                  }
                  style={{ objectPosition: focalPos }}
                  className="block w-full h-full object-cover md:!object-center"
                />
              </picture>
            );

            const slideStyle: React.CSSProperties = { flex: '0 0 100%' };
            const slideClass =
              'relative w-full min-w-full h-full m-0 p-0 block overflow-hidden';

            return href.startsWith('#') ? (
              <a
                key={`${slide.id}-${idx}`}
                href={href}
                style={slideStyle}
                aria-hidden={isClone || undefined}
                tabIndex={isClone ? -1 : undefined}
                onClick={(e) => handleSlideClick(e, href)}
                aria-label={altText}
                className={slideClass}
              >
                {pictureEl}
              </a>
            ) : (
              <Link
                key={`${slide.id}-${idx}`}
                href={href}
                style={slideStyle}
                aria-hidden={isClone || undefined}
                tabIndex={isClone ? -1 : undefined}
                onClick={(e) => handleSlideClick(e, href)}
                aria-label={altText}
                className={slideClass}
              >
                {pictureEl}
              </Link>
            );
          })}
        </div>

        {/* Desktop Arrows Inside Left & Right Edges (44px tap targets) */}
        {isLooping && (
          <>
            <button
              type="button"
              onClick={() => {
                stepPrev();
                resetHoldTimer();
              }}
              aria-label="Previous banner"
              className="hidden md:flex absolute left-2.5 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/55 hover:bg-white/85 backdrop-blur-xs text-rg-rosewood border border-white/60 items-center justify-center shadow-sm z-10 transition-colors"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => {
                stepNext();
                resetHoldTimer();
              }}
              aria-label="Next banner"
              className="hidden md:flex absolute right-2.5 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/55 hover:bg-white/85 backdrop-blur-xs text-rg-rosewood border border-white/60 items-center justify-center shadow-sm z-10 transition-colors"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}
      </div>

      {/* Dots & Pause/Play Same Row Directly Below Banner (8px margin) */}
      {isLooping && (
        <div
          className="mt-2 flex items-center justify-center gap-2.5"
          aria-label="Hero banner controls"
        >
          <div className="flex items-center gap-2" aria-label="Slide indicators">
            {banners.map((slide, idx) => (
              <button
                key={`dot-${slide.id}-${idx}`}
                type="button"
                onClick={() => {
                  goTo(idx);
                  resetHoldTimer();
                }}
                aria-label={`Go to banner ${idx + 1}`}
                aria-current={idx === activeIndex ? 'true' : undefined}
                className={`h-2.5 rounded-full transition-all ${
                  idx === activeIndex
                    ? 'w-7 bg-[#A24F5A]'
                    : 'w-2.5 bg-[#A24F5A]/30 hover:bg-[#A24F5A]/55'
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              setHoverPaused(false);
              setTouchPaused(false);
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
