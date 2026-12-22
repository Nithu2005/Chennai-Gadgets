import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetUser = vi.fn();

vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: () => ({
    auth: {
      getUser: mockGetUser,
    },
  }),
  createServiceRoleClient: () => null,
}));

import {
  GET as getOrderDetail,
  PATCH as patchOrderDetail,
} from '@/app/api/admin/orders/[id]/route';
import {
  COURIER_OPTIONS,
  getCourierTrackingUrl,
  normalizeCourierName,
  sanitizeOrdersReturnUrl,
} from '@/lib/couriers';
import { ensureOrderEventsNewestFirst } from '@/lib/orders/admin';

describe('Admin order back link sanitizer & courier tracking URLs', () => {
  it('sanitizes returnTo URLs safely without open redirects', () => {
    expect(sanitizeOrdersReturnUrl(undefined)).toBe('/admin/orders');
    expect(sanitizeOrdersReturnUrl('/admin/orders')).toBe('/admin/orders');
    expect(
      sanitizeOrdersReturnUrl('/admin/orders?status=placed&q=CG-100&page=2')
    ).toBe('/admin/orders?status=placed&q=CG-100&page=2');

    // Rejects external / invalid targets
    expect(sanitizeOrdersReturnUrl('https://evil.com/admin/orders')).toBe('/admin/orders');
    expect(sanitizeOrdersReturnUrl('//evil.com')).toBe('/admin/orders');
    expect(sanitizeOrdersReturnUrl('javascript:alert(1)')).toBe('/admin/orders');
    expect(sanitizeOrdersReturnUrl('/admin/products')).toBe('/admin/orders');
  });

  it('normalizes couriers and generates tracking URLs for known carriers only', () => {
    expect(COURIER_OPTIONS).toContain('DTDC');
    expect(COURIER_OPTIONS).toContain('Delhivery');
    expect(COURIER_OPTIONS).toContain('India Post');
    expect(COURIER_OPTIONS).toContain('Professional Courier');
    expect(COURIER_OPTIONS).toContain('Shiprocket');
    expect(COURIER_OPTIONS).toContain('Other');

    expect(normalizeCourierName('dtdc')).toBe('DTDC');
    expect(normalizeCourierName('Delhivery')).toBe('Delhivery');
    expect(normalizeCourierName('Unknown Express')).toBe('Other');

    expect(getCourierTrackingUrl('DTDC', 'D123456')).toContain('dtdc.in');
    expect(getCourierTrackingUrl('Delhivery', '99887766')).toContain('delhivery.com');
    expect(getCourierTrackingUrl('India Post', 'EK123456IN')).toContain('indiapost.gov.in');
    expect(getCourierTrackingUrl('Professional Courier', 'TP9988')).toContain('tpcindia.com');
    expect(getCourierTrackingUrl('Shiprocket', 'SR776655')).toContain('shiprocket.co');
    expect(getCourierTrackingUrl('Other', '123456')).toBeNull();
    expect(getCourierTrackingUrl('DTDC', '')).toBeNull();
  });

  it('backfills missing order_placed event using order created_at and returns newest first', async () => {
    const insertedPayloads: Array<Record<string, unknown>> = [];
    const mockEvents = [
      {
        id: 'ev-2',
        order_id: 'ord-1',
        event: 'status_changed',
        detail: 'Status changed from Placed to Shipped',
        created_at: '2026-12-20T06:00:00.000Z',
      },
    ];

    const fakeService = {
      from: () => ({
        select: () => ({
          eq: () => ({
            order: async () => ({ data: mockEvents, error: null }),
          }),
        }),
        insert: (row: Record<string, unknown>) => {
          insertedPayloads.push(row);
          return {
            select: () => ({
              maybeSingle: async () => ({
                data: { id: 'ev-1', ...row },
                error: null,
              }),
            }),
          };
        },
      }),
    } as unknown as Parameters<typeof ensureOrderEventsNewestFirst>[0];

    const events = await ensureOrderEventsNewestFirst(fakeService, {
      id: 'ord-1',
      order_number: 'CG-10001',
      payment_method: 'cod',
      total_amount: 499,
      created_at: '2026-12-19T10:00:00.000Z',
    });

    expect(insertedPayloads).toHaveLength(1);
    expect(insertedPayloads[0].event).toBe('order_placed');
    expect(insertedPayloads[0].created_at).toBe('2026-12-19T10:00:00.000Z');
    // Newest first
    expect(events[0].event).toBe('status_changed');
    expect(events[1].event).toBe('order_placed');
  });
});

describe('Admin order detail API auth enforcement', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://demo.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'demo-anon-key-123456';
    process.env.OWNER_EMAIL = 'owner@chennaigadgets.com';
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('rejects unauthenticated GET and PATCH on /api/admin/orders/[id] with 401', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

    const getRes = await getOrderDetail(
      new Request('http://localhost/api/admin/orders/ord-1'),
      { params: { id: 'ord-1' } }
    );
    expect(getRes.status).toBe(401);

    const patchRes = await patchOrderDetail(
      new Request('http://localhost/api/admin/orders/ord-1', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tracking_number: 'DTDC123' }),
      }),
      { params: { id: 'ord-1' } }
    );
    expect(patchRes.status).toBe(401);
  });
});
