import { NextResponse } from 'next/server';
import { calculateCouponDiscount } from '@/lib/pricing';
import { createPublicAnonClient } from '@/lib/supabase/server';
import type { Coupon } from '@/types/store';

export async function POST(request: Request) {
  let body: { code?: unknown; subtotal?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
  const subtotal = typeof body.subtotal === 'number' ? body.subtotal : 0;

  if (!code) {
    return NextResponse.json({ error: 'Enter a coupon code.' }, { status: 400 });
  }

  const supabase = createPublicAnonClient();
  if (!supabase) {
    return NextResponse.json({ error: 'Coupons unavailable.' }, { status: 503 });
  }

  const { data, error } = await supabase
    .from('coupons')
    .select('*')
    .ilike('code', code)
    .eq('is_active', true)
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json({ error: 'Invalid or expired coupon code.' }, { status: 404 });
  }

  const coupon = data as Coupon;
  if (coupon.expires_at && new Date(coupon.expires_at).getTime() < Date.now()) {
    return NextResponse.json({ error: 'This coupon has expired.' }, { status: 400 });
  }

  if (subtotal < coupon.min_order) {
    return NextResponse.json(
      { error: `Minimum order of ₹${coupon.min_order} required for ${coupon.code}.` },
      { status: 400 }
    );
  }

  const discount = calculateCouponDiscount(subtotal, coupon);
  return NextResponse.json({ coupon, discount });
}
