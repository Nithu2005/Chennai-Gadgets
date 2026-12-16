'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import type { HeroBanner } from '@/types/store';

export function HeroCarousel({ banners }: { banners: HeroBanner[] }) {
  const [trackIndex, setTrackIndex] = useState(0);
  const [transitionEnabled, setTransitionEnabled] = useState(true);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const didSwipeRef = useRef(false);
  const resumeTimerRef = useRef<number | null>(null);

  const count = banners.length;

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    return () => {
      if (resumeTimerRef.current) window.clearTimeout(resumeTimerRef.current);
    };
  }, []);

  const pauseAndResumeLater = useCallback((delayMs = 1500) => {
    setPaused(true);
    if (resumeTimerRef.current) window.clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = window.setTimeout(() => setPaused(false), delayMs);
  }, []);

  // Automatic 3-second infinite slide loop (respects prefers-reduced-motion)
  useEffect(() => {
    if (reducedMotion || paused || count <= 1) return;
    const intervalId = window.setInterval(() => {
      setTransitionEnabled(true);
      setTrackIndex((prev) => (prev >= count ? count : prev + 1));
    }, 3000);
    return () => window.clearInterval(intervalId);
  }, [paused, reducedMotion, count]);

  if (count === 0) return null;

  const isInfiniteLoop = count > 1 && !reducedMotion;
  // Clone first slide at the end so slide N -> slide 1 animates without jumping
  const trackSlides = isInfiniteLoop ? [...banners, banners[0]] : banners;
  const activeDot = trackIndex % count;

  const handleTransitionEnd = () => {
    if (!isInfiniteLoop || trackIndex < count) return;
    // Snap cleanly from cloned last slot back to real index 0 with no flash
    setTransitionEnabled(false);
    setTrackIndex(0);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setTransitionEnabled(true);
      });
    });
  };

  const goTo = (nextIdx: number) => {
    pauseAndResumeLater(1500);
    setTransitionEnabled(true);
    setTrackIndex(((nextIdx % count) + count) % count);
  };

  const goNext = () => {
    pauseAndResumeLater(1500);
    setTransitionEnabled(true);
    if (isInfiniteLoop) {
      setTrackIndex((prev) => (prev >= count ? count : prev + 1));
    } else {
      setTrackIndex((prev) => (prev + 1) % count);
    }
  };

  const goPrev = () => {
    pauseAndResumeLater(1500);
    setTransitionEnabled(true);
    setTrackIndex((prev) => (prev <= 0 ? count - 1 : prev - 1));
  };

  return (
    <section
      aria-label="Featured Promotions"
      onMouseEnter={() => {
        if (resumeTimerRef.current) window.clearTimeout(resumeTimerRef.current);
        setPaused(true);
      }}
      onMouseLeave={() => pauseAndResumeLater(1500)}
      onTouchStart={(e) => {
        if (resumeTimerRef.current) window.clearTimeout(resumeTimerRef.current);
        setPaused(true);
        didSwipeRef.current = false;
        const t = e.touches[0];
        if (t) touchStartRef.current = { x: t.clientX, y: t.clientY };
      }}
      onTouchEnd={(e) => {
        const start = touchStartRef.current;
        touchStartRef.current = null;
        if (start && count > 1) {
          const t = e.changedTouches[0];
          const dx = t.clientX - start.x;
          const dy = t.clientY - start.y;
          if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
            didSwipeRef.current = true;
            if (dx < 0) goNext();
            else goPrev();
            return;
          }
        }
        pauseAndResumeLater(1500);
      }}
      className="relative"
    >
      <h1 className="sr-only">
        Chennai Gadgets — Smart Living Starts Here. Best Gadgets. Best Prices.
      </h1>

      <div className="relative overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
        <div
          onTransitionEnd={handleTransitionEnd}
          className={`flex ${
            transitionEnabled
              ? 'transition-transform duration-500 ease-out'
              : ''
          }`}
          style={{ transform: `translateX(-${trackIndex * 100}%)` }}
        >
          {trackSlides.map((slide, idx) => {
            const isArtworkBanner =
              slide.bg_gradient === 'artwork' ||
              slide.image_url.includes('/images/banners/');
            const isContainVisual =
              slide.bg_gradient === 'contain' ||
              /features|views|infographic|collage/i.test(slide.image_url);

            return (
              <div key={`${slide.id}-${idx}`} className="min-w-full shrink-0">
                {isArtworkBanner ? (
                  <Link
                    href={slide.cta_href || '/shop'}
                    onClick={(e) => {
                      if (didSwipeRef.current) {
                        e.preventDefault();
                        didSwipeRef.current = false;
                      }
                    }}
                    aria-label={`${slide.title} — ${slide.cta_text || 'Shop Now'}`}
                    className="block relative aspect-[2/1] w-full bg-[#0A2558]"
                  >
                    <Image
                      src={slide.image_url}
                      alt={slide.title}
                      fill
                      priority={idx === 0}
                      quality={85}
                      sizes="(max-width: 768px) 100vw, 1280px"
                      className="object-cover"
                    />
                  </Link>
                ) : (
                  <Link
                    href={slide.cta_href || '/shop'}
                    onClick={(e) => {
                      if (didSwipeRef.current) {
                        e.preventDefault();
                        didSwipeRef.current = false;
                      }
                    }}
                    className={`relative block overflow-hidden bg-gradient-to-br ${
                      slide.bg_gradient ||
                      'from-[#EAF3FF] via-[#DCEBFF] to-[#C8DFFF]'
                    } p-4 sm:p-8 lg:p-10`}
                  >
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-6 items-center">
                      <div className="md:col-span-6 space-y-2.5 sm:space-y-4 z-10">
                        <span className="inline-block px-3 py-1 rounded-full bg-white/85 text-[#0D5BC6] text-[11px] font-extrabold uppercase tracking-wider">
                          Extra 25% OFF on Prepaid Orders
                        </span>
                        <h2 className="text-xl sm:text-3xl lg:text-4xl font-extrabold text-[#0A2558] tracking-tight leading-[1.15]">
                          {slide.title}
                        </h2>
                        {slide.subtitle && (
                          <p className="text-xs sm:text-base font-semibold text-[#0A2558]/85 max-w-lg">
                            {slide.subtitle}
                          </p>
                        )}
                        <span className="inline-flex items-center gap-2 rounded-full bg-[#0D3878] text-white text-xs sm:text-sm font-bold px-5 py-2.5 shadow-sm">
                          <span>{slide.cta_text || 'Shop Now'}</span>
                          <ArrowRight className="w-4 h-4" />
                        </span>
                      </div>

                      <div className="md:col-span-6">
                        <div className="relative aspect-[4/3] sm:aspect-video w-full overflow-hidden rounded-xl bg-white">
                          <Image
                            src={slide.image_url}
                            alt={slide.title}
                            fill
                            priority={idx === 0}
                            quality={85}
                            sizes="(max-width: 768px) 100vw, 640px"
                            className={
                              isContainVisual
                                ? 'object-contain p-2'
                                : 'object-cover object-center'
                            }
                          />
                        </div>
                      </div>
                    </div>
                  </Link>
                )}
              </div>
            );
          })}
        </div>

        {/* Desktop Prev/Next Arrows */}
        {count > 1 && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous slide"
              className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-[#0A2558] items-center justify-center shadow z-10"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Next slide"
              className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-[#0A2558] items-center justify-center shadow z-10"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}
      </div>

      {/* Dot Indicators Below Slider */}
      {count > 1 && (
        <div className="mt-3 flex items-center justify-center gap-2">
          {banners.map((slide, idx) => (
            <button
              key={`dot-${slide.id}-${idx}`}
              type="button"
              onClick={() => goTo(idx)}
              aria-label={`Go to slide ${idx + 1}`}
              className={`h-2 rounded-full transition-all ${
                idx === activeDot
                  ? 'w-6 bg-[#0D5BC6]'
                  : 'w-2 bg-[#0D5BC6]/30 hover:bg-[#0D5BC6]/50'
              }`}
            />
          ))}
        </div>
      )}
    </section>
  );
}
