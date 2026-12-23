export interface PincodeLookupResult {
  pincode: string;
  city: string;
  state: string;
  serviceable: boolean;
  deliveryDays: number;
  codAvailable: boolean;
  estimatedDeliveryDate: string;
}

export const STANDARD_DELIVERY_MIN_DAYS = 3;
export const STANDARD_DELIVERY_MAX_DAYS = 4;
export const STANDARD_DELIVERY_DAYS = STANDARD_DELIVERY_MIN_DAYS;

function addIstDays(baseDate: Date, days: number): Date {
  const istDateStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(baseDate);
  const [year, month, day] = istDateStr.split('-').map(Number);
  return new Date(
    Date.UTC(year || 2026, (month || 1) - 1, (day || 1) + days, 12, 0, 0)
  );
}

function formatIstShortDate(dt: Date): string {
  return dt.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

export function formatEstimatedDeliveryDate(
  minDays: number = STANDARD_DELIVERY_MIN_DAYS,
  baseDate: Date = new Date(),
  maxDays: number = STANDARD_DELIVERY_MAX_DAYS
): string {
  const safeMin = Math.max(
    1,
    Math.round(Number.isFinite(minDays) ? minDays : STANDARD_DELIVERY_MIN_DAYS)
  );
  const safeMax = Math.max(
    safeMin + 1,
    Math.round(
      Number.isFinite(maxDays) ? maxDays : safeMin + 1
    )
  );

  // Compute today's calendar date explicitly in India Standard Time (Asia/Kolkata)
  // so UTC server midnight never shifts the 3 - 4 days delivery window.
  const firstDate = formatIstShortDate(addIstDays(baseDate, safeMin));
  const secondDate = formatIstShortDate(addIstDays(baseDate, safeMax));
  return `${firstDate} or ${secondDate} (${safeMin} - ${safeMax} days)`;
}

/**
 * Built-in fast regional fallback for common Indian pincode prefixes
 * when external postal lookup is unavailable or slow.
 */
export function inferCityStateFromPincodePrefix(
  pincode: string
): { city: string; state: string } | null {
  if (!/^[0-9]{6}$/.test(pincode)) return null;
  const p3 = Number(pincode.slice(0, 3));
  const p2 = Number(pincode.slice(0, 2));

  if (p3 >= 600 && p3 <= 603) return { city: 'Chennai', state: 'Tamil Nadu' };
  if (p2 >= 60 && p2 <= 64) return { city: 'Tamil Nadu', state: 'Tamil Nadu' };
  if (p3 === 560) return { city: 'Bengaluru', state: 'Karnataka' };
  if (p3 >= 500 && p3 <= 509) return { city: 'Hyderabad', state: 'Telangana' };
  if (p3 === 400 || p3 === 401) return { city: 'Mumbai', state: 'Maharashtra' };
  if (p3 === 411) return { city: 'Pune', state: 'Maharashtra' };
  if (p3 === 110) return { city: 'New Delhi', state: 'Delhi' };
  if (p3 === 700) return { city: 'Kolkata', state: 'West Bengal' };
  if (p3 === 682) return { city: 'Kochi', state: 'Kerala' };
  return null;
}

/**
 * Look up city and state from India Post public API with a tight timeout.
 */
export async function fetchPostalPincodeInfo(
  pincode: string
): Promise<{ city: string; state: string } | null> {
  if (!/^[0-9]{6}$/.test(pincode)) return null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(`https://api.postalpincode.in/pincode/${pincode}`, {
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) return inferCityStateFromPincodePrefix(pincode);
    const json = (await res.json()) as Array<{
      Status?: string;
      PostOffice?: Array<{ District?: string; State?: string }>;
    }>;

    const office = json?.[0]?.PostOffice?.[0];
    if (json?.[0]?.Status === 'Success' && office?.District && office?.State) {
      return { city: office.District, state: office.State };
    }
  } catch {
    // Fall back to prefix map on network error/timeout
  }

  return inferCityStateFromPincodePrefix(pincode);
}
