/**
 * Format an integer or decimal rupee amount using the Indian numbering system
 * (e.g., 1999 -> "₹1,999", 100000 -> "₹1,00,000").
 */
export function formatINR(amount: number): string {
  const safeAmount = Number.isFinite(amount) ? Math.round(amount) : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(safeAmount);
}

/**
 * Compute integer discount percentage when MRP is strictly greater than selling price.
 */
export function calculateDiscountPercent(
  price: number,
  mrp: number | null | undefined
): number | null {
  if (!mrp || !Number.isFinite(mrp) || mrp <= price || price < 0) {
    return null;
  }
  const pct = Math.round(((mrp - price) / mrp) * 100);
  return pct > 0 ? pct : null;
}
