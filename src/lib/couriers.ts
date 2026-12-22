export const COURIER_OPTIONS = [
  'DTDC',
  'Delhivery',
  'India Post',
  'Professional Courier',
  'Shiprocket',
  'Other',
] as const;

export type CourierName = (typeof COURIER_OPTIONS)[number];

/**
 * Normalize an incoming courier string against the allowed list (or empty string).
 */
export function normalizeCourierName(raw: unknown): string {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value) return '';
  const match = COURIER_OPTIONS.find(
    (c) => c.toLowerCase() === value.toLowerCase()
  );
  return match ?? 'Other';
}

/**
 * Build an external courier parcel-tracking URL when the courier has a known endpoint.
 * Returns null for "Other" or empty tracking numbers so no broken tracking link is shown.
 */
export function getCourierTrackingUrl(
  courierName?: string | null,
  trackingNumber?: string | null
): string | null {
  const tracking = (trackingNumber ?? '').trim();
  const courier = (courierName ?? '').trim();
  if (!tracking || !courier) return null;

  switch (courier) {
    case 'DTDC':
      return `https://www.dtdc.in/tracking/tracking_results.asp?Ttype=awb_no&strCnno=${encodeURIComponent(tracking)}`;
    case 'Delhivery':
      return `https://www.delhivery.com/track/package/${encodeURIComponent(tracking)}`;
    case 'India Post':
      return 'https://www.indiapost.gov.in/_layouts/15/dop.portal.tracking/trackconsignment.aspx';
    case 'Professional Courier':
      return 'https://www.tpcindia.com/';
    case 'Shiprocket':
      return `https://shiprocket.co/tracking/${encodeURIComponent(tracking)}`;
    default:
      return null;
  }
}

/**
 * Validate admin back-link query param so only safe internal /admin/orders routes are allowed.
 */
export function sanitizeOrdersReturnUrl(raw?: string | string[] | null): string {
  const str = Array.isArray(raw) ? raw[0] : raw;
  if (typeof str !== 'string') return '/admin/orders';
  const trimmed = str.trim();
  if (!trimmed || trimmed.length > 500) return '/admin/orders';
  if (
    trimmed === '/admin/orders' ||
    trimmed.startsWith('/admin/orders?')
  ) {
    return trimmed;
  }
  return '/admin/orders';
}
