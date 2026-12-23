import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  CUSTOMER_OTP_CHALLENGE_COOKIE,
  CUSTOMER_SESSION_COOKIE,
  createCustomerSessionToken,
  verifyOtpChallengeToken,
} from '@/lib/auth/customer-otp';
import { enforceKeyedRateLimit, extractClientIp } from '@/lib/orders/server';
import { createServiceRoleClient } from '@/lib/supabase/server';

export async function POST(request: Request) {
  let body: { phone?: unknown; otp?: unknown; name?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 });
  }

  const phone =
    typeof body.phone === 'string'
      ? body.phone.replace(/\D/g, '').slice(-10)
      : '';
  const otp =
    typeof body.otp === 'string' ? body.otp.replace(/\D/g, '').slice(0, 6) : '';
  const overrideName =
    typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';

  if (!/^[6-9][0-9]{9}$/.test(phone) || otp.length !== 6) {
    return NextResponse.json(
      { error: 'Enter your 10-digit mobile number and 6-digit OTP.' },
      { status: 400 }
    );
  }

  const ip = extractClientIp(request);
  const rateCheck = await enforceKeyedRateLimit({
    keys: [
      `otp:verify:phone:${phone}`,
      ...(ip && ip !== 'unknown' ? [`otp:verify:ip:${ip}`] : []),
    ],
    maxAttempts: 8,
    windowMs: 10 * 60 * 1000,
    errorMessage: 'Too many invalid OTP attempts. Please request a fresh OTP.',
  });
  if (!rateCheck.ok) {
    return NextResponse.json({ error: rateCheck.error }, { status: 429 });
  }

  const challengeToken = cookies().get(CUSTOMER_OTP_CHALLENGE_COOKIE)?.value;
  const check = verifyOtpChallengeToken({ token: challengeToken, phone, otp });
  if (!check.ok) {
    return NextResponse.json({ error: check.error }, { status: 400 });
  }

  const customerName = overrideName || check.payload.name || '';
  const service = createServiceRoleClient();
  if (service) {
    try {
      const { data: existing } = await service
        .from('customers')
        .select('id, name')
        .eq('phone', phone)
        .maybeSingle();

      if (existing) {
        if (customerName && !existing.name) {
          await service
            .from('customers')
            .update({ name: customerName })
            .eq('id', existing.id);
        }
      } else {
        await service.from('customers').insert({
          phone,
          name: customerName || 'Store Visitor',
          source: 'otp_login',
        });
      }
    } catch {
      // Non-fatal if customer upsert hits optional column constraint
    }
  }

  const sessionToken = createCustomerSessionToken({
    phone,
    name: customerName,
  });

  const res = NextResponse.json({
    ok: true,
    customer: {
      phone,
      name: customerName,
    },
  });

  const isHttps =
    request.headers.get('x-forwarded-proto') === 'https' ||
    request.url.startsWith('https://');

  res.cookies.delete(CUSTOMER_OTP_CHALLENGE_COOKIE);
  res.cookies.set(CUSTOMER_SESSION_COOKIE, sessionToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    path: '/',
    maxAge: 30 * 24 * 60 * 60,
  });

  return res;
}
