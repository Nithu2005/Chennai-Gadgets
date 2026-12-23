'use client';

export interface SavedOrderReceipt {
  orderNumber: string;
  receiptToken: string;
  phone?: string;
  savedAt: string;
}

const MY_ORDERS_STORAGE_KEY = 'cg_my_orders_v1';
const MAX_SAVED_ORDERS = 40;

export function loadMyOrderReceipts(): SavedOrderReceipt[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(MY_ORDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedOrderReceipt =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as SavedOrderReceipt).orderNumber === 'string' &&
          typeof (item as SavedOrderReceipt).receiptToken === 'string'
      )
      .slice(0, MAX_SAVED_ORDERS);
  } catch {
    return [];
  }
}

export function saveMyOrderReceipt(entry: {
  orderNumber: string;
  receiptToken: string;
  phone?: string;
}): SavedOrderReceipt[] {
  if (typeof window === 'undefined') return [];
  const orderNumber = entry.orderNumber.trim().toUpperCase();
  const receiptToken = entry.receiptToken.trim();
  if (!orderNumber || !receiptToken) return loadMyOrderReceipts();

  const existing = loadMyOrderReceipts().filter(
    (r) => r.orderNumber.toUpperCase() !== orderNumber
  );
  const next: SavedOrderReceipt[] = [
    {
      orderNumber,
      receiptToken,
      phone: entry.phone?.replace(/\D/g, '').slice(-10) || undefined,
      savedAt: new Date().toISOString(),
    },
    ...existing,
  ].slice(0, MAX_SAVED_ORDERS);

  try {
    window.localStorage.setItem(MY_ORDERS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota / private mode issues
  }
  return next;
}
