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
