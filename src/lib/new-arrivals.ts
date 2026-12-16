import type { Product } from '@/types/product';

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Select products eligible for the New Arrivals section:
 * - Excludes products where owner turned `show_in_new_arrivals` OFF
 * - Sorted newest first (`created_at` descending)
 * - Keeps the 12 most recent products, AND any product added in the last 30 days
 */
export function getNewArrivalsList(
  products: Product[],
  maxCount?: number
): Product[] {
  const now = Date.now();
  const eligible = products
    .filter((p) => p.show_in_new_arrivals !== false)
    .sort(
      (a, b) =>
        new Date(b.created_at || 0).getTime() -
        new Date(a.created_at || 0).getTime()
    );

  // At least the 12 newest, plus any additional items added within the last 30 days
  const within30DaysOrTop12 = eligible.filter((p, idx) => {
    if (idx < 12) return true;
    const createdMs = new Date(p.created_at || 0).getTime();
    return Number.isFinite(createdMs) && now - createdMs <= THIRTY_DAYS_MS;
  });

  if (typeof maxCount === 'number') {
    return within30DaysOrTop12.slice(0, maxCount);
  }
  return within30DaysOrTop12;
}
