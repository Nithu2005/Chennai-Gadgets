'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

/**
 * Bidirectional cloned-slide loop controller:
 * Builds `[last, ...items, first]` when `items.length > 1` so:
 * - "next" on the last slide smoothly advances forward into cloned slide 1, then snaps silently to real index 1.
 * - "prev" on the first slide smoothly slides backward into cloned last slide, then snaps silently to real index N.
 * Zero rewind glitch ever occurs.
 */
export function useInfiniteSlider<T>(items: readonly T[], transitionMs = 350) {
  const count = items.length;
  const isLooping = count > 1;

  const trackItems = useMemo(() => {
    if (!isLooping) return items as T[];
    return [items[count - 1], ...items, items[0]];
  }, [items, count, isLooping]);

  // Index inside trackItems (real items live at 1..count when isLooping)
  const [trackIndex, setTrackIndex] = useState(isLooping ? 1 : 0);
  const [transitionEnabled, setTransitionEnabled] = useState(true);
  const snapTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setTransitionEnabled(false);
    setTrackIndex(count > 1 ? 1 : 0);
    const id = window.requestAnimationFrame(() => {
      setTransitionEnabled(true);
    });
    return () => window.cancelAnimationFrame(id);
  }, [count]);

  const clearSnapTimer = useCallback(() => {
    if (snapTimerRef.current) {
      window.clearTimeout(snapTimerRef.current);
      snapTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearSnapTimer, [clearSnapTimer]);

  const snapSilentlyTo = useCallback((targetTrackIdx: number) => {
    setTransitionEnabled(false);
    setTrackIndex(targetTrackIdx);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setTransitionEnabled(true);
      });
    });
  }, []);

  const handleTransitionEnd = useCallback(() => {
    if (!isLooping) return;
    clearSnapTimer();
    if (trackIndex >= count + 1) {
      snapSilentlyTo(1);
    } else if (trackIndex <= 0) {
      snapSilentlyTo(count);
    }
  }, [isLooping, trackIndex, count, clearSnapTimer, snapSilentlyTo]);

  const scheduleFallbackSnap = useCallback(
    (nextTrackIdx: number) => {
      if (!isLooping) return;
      clearSnapTimer();
      if (nextTrackIdx >= count + 1) {
        snapTimerRef.current = window.setTimeout(
          () => snapSilentlyTo(1),
          transitionMs + 40
        );
      } else if (nextTrackIdx <= 0) {
        snapTimerRef.current = window.setTimeout(
          () => snapSilentlyTo(count),
          transitionMs + 40
        );
      }
    },
    [isLooping, count, clearSnapTimer, snapSilentlyTo, transitionMs]
  );

  const stepNext = useCallback(() => {
    if (!isLooping) return;
    setTransitionEnabled(true);
    setTrackIndex((prev) => {
      const base = prev >= count + 1 ? 1 : prev <= 0 ? count : prev;
      const next = base + 1;
      scheduleFallbackSnap(next);
      return next;
    });
  }, [isLooping, count, scheduleFallbackSnap]);

  const stepPrev = useCallback(() => {
    if (!isLooping) return;
    setTransitionEnabled(true);
    setTrackIndex((prev) => {
      const base = prev >= count + 1 ? 1 : prev <= 0 ? count : prev;
      const next = base - 1;
      scheduleFallbackSnap(next);
      return next;
    });
  }, [isLooping, count, scheduleFallbackSnap]);

  const goTo = useCallback(
    (realIdx: number) => {
      if (count === 0) return;
      const normalized = ((realIdx % count) + count) % count;
      if (!isLooping) {
        setTrackIndex(normalized);
        return;
      }
      clearSnapTimer();
      setTransitionEnabled(true);
      setTrackIndex(normalized + 1);
    },
    [count, isLooping, clearSnapTimer]
  );

  const activeIndex = useMemo(() => {
    if (count === 0) return 0;
    if (!isLooping) return 0;
    return (((trackIndex - 1) % count) + count) % count;
  }, [count, isLooping, trackIndex]);

  return {
    trackItems,
    trackIndex,
    activeIndex,
    transitionEnabled,
    isLooping,
    stepNext,
    stepPrev,
    goTo,
    handleTransitionEnd,
  };
}
