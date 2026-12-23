'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, X } from 'lucide-react';
import { CART_STORAGE_KEY } from '@/lib/constants';
import type { CartItem, Product } from '@/types/product';

const SAVED_STORAGE_KEY = 'chennai_gadgets_saved_v1';

interface CartToastState {
  id: number;
  productName: string;
}

interface CartContextValue {
  items: CartItem[];
  savedItems: Product[];
  isHydrated: boolean;
  isDrawerOpen: boolean;
  totalItems: number;
  totalAmount: number;
  openDrawer: () => void;
  closeDrawer: () => void;
  addItem: (product: Product, quantity?: number) => void;
  removeItem: (productId: string) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  clearCart: () => void;
  saveForLater: (productId: string) => void;
  moveToCartFromSaved: (productId: string) => void;
  removeSavedItem: (productId: string) => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [savedItems, setSavedItems] = useState<Product[]>([]);
  const [isHydrated, setIsHydrated] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [toast, setToast] = useState<CartToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(CART_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setItems(
            parsed.filter(
              (entry): entry is CartItem =>
                Boolean(entry?.product?.id) &&
                typeof entry?.product?.price === 'number' &&
                typeof entry?.quantity === 'number' &&
                entry.quantity > 0
            )
          );
        }
      }
      const rawSaved = window.localStorage.getItem(SAVED_STORAGE_KEY);
      if (rawSaved) {
        const parsedSaved = JSON.parse(rawSaved);
        if (Array.isArray(parsedSaved)) {
          setSavedItems(parsedSaved.filter((p): p is Product => Boolean(p?.id)));
        }
      }
    } catch {
      // Ignore malformed localStorage
    } finally {
      setIsHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
      window.localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(savedItems));
    } catch {
      // Ignore storage quota errors
    }
  }, [items, savedItems, isHydrated]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const openDrawer = useCallback(() => setIsDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setIsDrawerOpen(false), []);

  const triggerToast = useCallback((productName: string) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), productName });
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3800);
  }, []);

  const addItem = useCallback(
    (product: Product, quantity = 1) => {
      if (!product.in_stock) return;
      const qtyToAdd = Math.max(1, Math.floor(quantity));
      setItems((prev) => {
        const existing = prev.find((item) => item.product.id === product.id);
        if (existing) {
          return prev.map((item) =>
            item.product.id === product.id
              ? { ...item, product, quantity: item.quantity + qtyToAdd }
              : item
          );
        }
        return [...prev, { product, quantity: qtyToAdd }];
      });
      triggerToast(product.name);
    },
    [triggerToast]
  );

  const removeItem = useCallback((productId: string) => {
    setItems((prev) => prev.filter((item) => item.product.id !== productId));
  }, []);

  const updateQuantity = useCallback((productId: string, quantity: number) => {
    if (quantity <= 0) {
      setItems((prev) => prev.filter((item) => item.product.id !== productId));
      return;
    }
    setItems((prev) =>
      prev.map((item) =>
        item.product.id === productId
          ? { ...item, quantity: Math.floor(quantity) }
          : item
      )
    );
  }, []);

  const clearCart = useCallback(() => setItems([]), []);

  const saveForLater = useCallback((productId: string) => {
    setItems((prev) => {
      const target = prev.find((i) => i.product.id === productId);
      if (target) {
        setSavedItems((s) =>
          s.some((p) => p.id === productId) ? s : [target.product, ...s]
        );
      }
      return prev.filter((i) => i.product.id !== productId);
    });
  }, []);

  const moveToCartFromSaved = useCallback(
    (productId: string) => {
      setSavedItems((prev) => {
        const target = prev.find((p) => p.id === productId);
        if (target && target.in_stock) {
          addItem(target, 1);
        }
        return prev.filter((p) => p.id !== productId);
      });
    },
    [addItem]
  );

  const removeSavedItem = useCallback((productId: string) => {
    setSavedItems((prev) => prev.filter((p) => p.id !== productId));
  }, []);

  const totalItems = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity, 0),
    [items]
  );

  const totalAmount = useMemo(
    () => items.reduce((sum, item) => sum + item.product.price * item.quantity, 0),
    [items]
  );

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      savedItems,
      isHydrated,
      isDrawerOpen,
      totalItems,
      totalAmount,
      openDrawer,
      closeDrawer,
      addItem,
      removeItem,
      updateQuantity,
      clearCart,
      saveForLater,
      moveToCartFromSaved,
      removeSavedItem,
    }),
    [
      items,
      savedItems,
      isHydrated,
      isDrawerOpen,
      totalItems,
      totalAmount,
      openDrawer,
      closeDrawer,
      addItem,
      removeItem,
      updateQuantity,
      clearCart,
      saveForLater,
      moveToCartFromSaved,
      removeSavedItem,
    ]
  );

  return (
    <CartContext.Provider value={value}>
      {children}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-24 right-4 left-4 sm:left-auto sm:w-96 z-50 flex items-center justify-between gap-3 rounded-2xl bg-rg-rosewood text-white px-4 py-3 shadow-xl border border-rg-border/30"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <CheckCircle2 className="w-5 h-5 text-rg-wa shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-bold">
                Added to cart ({totalItems} {totalItems === 1 ? 'item' : 'items'})
              </p>
              <p className="text-[11px] text-white/80 truncate">{toast.productName}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Link
              href="/cart"
              onClick={() => setToast(null)}
              className="px-2.5 py-1.5 rounded-lg border border-white/25 bg-white/10 hover:bg-white/20 text-white text-xs font-bold whitespace-nowrap"
            >
              View Cart
            </Link>
            <Link
              href="/checkout"
              onClick={() => setToast(null)}
              className="px-2.5 py-1.5 rounded-lg bg-rg-primary hover:bg-rg-primary-hover text-white text-xs font-bold whitespace-nowrap"
            >
              Checkout
            </Link>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="p-1 text-white/70 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within a CartProvider');
  return ctx;
}
