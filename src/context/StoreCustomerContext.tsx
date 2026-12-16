'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Product } from '@/types/product';

const WISHLIST_STORAGE_KEY = 'chennai_gadgets_wishlist_v1';
const RECENTLY_VIEWED_KEY = 'chennai_gadgets_recent_v1';

interface StoreCustomerContextValue {
  wishlistIds: string[];
  wishlistProducts: Product[];
  recentlyViewed: Product[];
  isWishlisted: (productId: string) => boolean;
  toggleWishlist: (product: Product) => void;
  recordRecentlyViewed: (product: Product) => void;
}

const StoreCustomerContext = createContext<StoreCustomerContextValue | null>(null);

export function StoreCustomerProvider({ children }: { children: React.ReactNode }) {
  const [wishlistProducts, setWishlistProducts] = useState<Product[]>([]);
  const [recentlyViewed, setRecentlyViewed] = useState<Product[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const rawWish = window.localStorage.getItem(WISHLIST_STORAGE_KEY);
      if (rawWish) {
        const parsed = JSON.parse(rawWish);
        if (Array.isArray(parsed)) {
          setWishlistProducts(parsed.filter((p): p is Product => Boolean(p?.id)));
        }
      }
      const rawRecent = window.localStorage.getItem(RECENTLY_VIEWED_KEY);
      if (rawRecent) {
        const parsedRecent = JSON.parse(rawRecent);
        if (Array.isArray(parsedRecent)) {
          setRecentlyViewed(parsedRecent.filter((p): p is Product => Boolean(p?.id)));
        }
      }
    } catch {
      // Ignore malformed storage
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(wishlistProducts));
      window.localStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify(recentlyViewed));
    } catch {
      // Ignore storage quota
    }
  }, [wishlistProducts, recentlyViewed, hydrated]);

  const wishlistIds = useMemo(
    () => wishlistProducts.map((p) => p.id),
    [wishlistProducts]
  );

  const isWishlisted = useCallback(
    (productId: string) => wishlistIds.includes(productId),
    [wishlistIds]
  );

  const toggleWishlist = useCallback((product: Product) => {
    setWishlistProducts((prev) => {
      const exists = prev.some((p) => p.id === product.id);
      if (exists) {
        return prev.filter((p) => p.id !== product.id);
      }
      return [product, ...prev];
    });
  }, []);

  const recordRecentlyViewed = useCallback((product: Product) => {
    setRecentlyViewed((prev) => {
      const filtered = prev.filter((p) => p.id !== product.id);
      return [product, ...filtered].slice(0, 10);
    });
  }, []);

  const value = useMemo<StoreCustomerContextValue>(
    () => ({
      wishlistIds,
      wishlistProducts,
      recentlyViewed,
      isWishlisted,
      toggleWishlist,
      recordRecentlyViewed,
    }),
    [
      wishlistIds,
      wishlistProducts,
      recentlyViewed,
      isWishlisted,
      toggleWishlist,
      recordRecentlyViewed,
    ]
  );

  return (
    <StoreCustomerContext.Provider value={value}>
      {children}
    </StoreCustomerContext.Provider>
  );
}

export function useStoreCustomer() {
  const ctx = useContext(StoreCustomerContext);
  if (!ctx) {
    throw new Error('useStoreCustomer must be used within a StoreCustomerProvider');
  }
  return ctx;
}
