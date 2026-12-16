'use client';

import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';

const SCROLL_PREFIX = 'cg:scroll:';
const LAST_ITEM_PREFIX = 'cg:last-product:';

/**
 * Saves and restores a horizontal product row's scrollLeft position AND
 * last tapped product card in sessionStorage so browser Back / in-app Back
 * returns the user to their exact spot with zero jump before paint.
 */
export function usePreservedRowScroll(
  rowKey: string,
  options?: {
    itemCount?: number;
    onRestored?: () => void;
    disabled?: boolean;
  }
) {
  const rowRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<number | null>(null);
  const hasSavedStateRef = useRef(false);
  const onRestoredRef = useRef(options?.onRestored);
  onRestoredRef.current = options?.onRestored;

  const storageKey = `${SCROLL_PREFIX}${rowKey}`;
  const lastProductKey = `${LAST_ITEM_PREFIX}${rowKey}`;

  const savePosition = useCallback(
    (productId?: string) => {
      if (typeof window === 'undefined' || !rowRef.current) return;
      try {
        window.sessionStorage.setItem(
          storageKey,
          String(Math.round(rowRef.current.scrollLeft))
        );
        if (productId) {
          window.sessionStorage.setItem(lastProductKey, productId);
        }
      } catch {
        // Ignore storage quota errors
      }
    },
    [storageKey, lastProductKey]
  );

  const restorePosition = useCallback(() => {
    if (options?.disabled || typeof window === 'undefined') return false;
    const container = rowRef.current;
    if (!container) return false;

    let restored = false;
    try {
      const rawScroll = window.sessionStorage.getItem(storageKey);
      const savedLeft = rawScroll !== null ? Number(rawScroll) : NaN;
      if (Number.isFinite(savedLeft) && savedLeft >= 0) {
        container.scrollLeft = savedLeft;
        hasSavedStateRef.current = true;
        restored = true;
      }

      const lastId = window.sessionStorage.getItem(lastProductKey);
      if (lastId) {
        const escaped =
          typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
            ? CSS.escape(lastId)
            : lastId.replace(/"/g, '\\"');
        const target = container.querySelector<HTMLElement>(
          `[data-product-id="${escaped}"]`
        );
        if (target) {
          const cRect = container.getBoundingClientRect();
          const tRect = target.getBoundingClientRect();
          const isFullyVisible =
            tRect.left >= cRect.left - 4 && tRect.right <= cRect.right + 4;
          if (!isFullyVisible) {
            target.scrollIntoView({ inline: 'center', block: 'nearest' });
          }
          restored = true;
        }
      }
    } catch {
      // Ignore
    }

    if (restored) {
      onRestoredRef.current?.();
    }
    return restored;
  }, [options?.disabled, storageKey, lastProductKey]);

  // Synchronous restore before paint
  useLayoutEffect(() => {
    restorePosition();
  }, [restorePosition, options?.itemCount]);

  // Re-assert after images/fonts finish laying out
  useEffect(() => {
    if (options?.disabled) return;
    const t1 = window.setTimeout(() => restorePosition(), 80);
    const t2 = window.setTimeout(() => restorePosition(), 260);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [restorePosition, options?.disabled]);

  // Save on scroll (debounced) + before leaving page
  useEffect(() => {
    const el = rowRef.current;
    if (!el || options?.disabled) return;

    const handleScroll = () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
      debounceRef.current = window.setTimeout(() => {
        savePosition();
      }, 120);
    };

    const handlePageHide = () => savePosition();

    el.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      el.removeEventListener('scroll', handleScroll);
      window.removeEventListener('pagehide', handlePageHide);
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, [savePosition, options?.disabled]);

  const handleRowClickCapture = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      const target = e.target as HTMLElement | null;
      const card = target?.closest<HTMLElement>('[data-product-id]');
      savePosition(card?.dataset.productId);
    },
    [savePosition]
  );

  const handleRowImageLoadCapture = useCallback(() => {
    if (hasSavedStateRef.current) {
      restorePosition();
    }
  }, [restorePosition]);

  return {
    rowRef,
    hasSavedStateRef,
    savePosition,
    restorePosition,
    handleRowClickCapture,
    handleRowImageLoadCapture,
  };
}
