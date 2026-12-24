import crypto from 'crypto';
import { NextResponse } from 'next/server';
import {
  CUSTOMER_OTP_CHALLENGE_COOKIE,
  CUSTOMER_SESSION_COOKIE,
  createCustomerSessionToken,
  createOtpChallengeToken,
  upsertCustomerRecord,
} from '@/lib/auth/customer-otp';
import { sendOtpSms } from '@/lib/messaging/providers';
import { enforceKeyedRateLimit, extractClientIp } from '@/lib/orders/server';

export async function POST(request: Request) {
  let body: { phone?: unknown; name?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 });
  }

  const rawPhone = typeof body.phone === 'string' ? body.phone : '';
  const phone = rawPhone.replace(/\D/g, '').slice(-10);
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';

  if (!/^[6-9][0-9]{9}$/.test(phone)) {
    return NextResponse.json(
      { error: 'Enter a valid 10-digit Indian mobile number.' },
      { status: 400 }
    );
  }

  const ip = extractClientIp(request);
  const keys = [`otp:send:phone:${phone}`];
  if (ip && ip !== 'unknown') {
    keys.push(`otp:send:ip:${ip}`);
  }
  const rateCheck = await enforceKeyedRateLimit({
    keys,
    maxAttempts: 6,
    windowMs: 10 * 60 * 1000,
    errorMessage: 'Too many OTP requests. Please wait a few minutes and try again.',
  });
  if (!rateCheck.ok) {
    return NextResponse.json({ error: rateCheck.error }, { status: 429 });
  }

  const otp = String(crypto.randomInt(100000, 999999));
  const challengeToken = createOtpChallengeToken({ phone, name, otp });
  const isHttps =
    request.headers.get('x-forwarded-proto') === 'https' ||
    request.url.startsWith('https://');

  const smsRes = await sendOtpSms({ phone, name, otp });
  if (!smsRes.ok) {
    if (smsRes.unconfigured) {
      // Free mobile sign-in mode when no paid SMS gateway key is configured yet.
      await upsertCustomerRecord({ phone, name, source: 'mobile_login' });
      const sessionToken = createCustomerSessionToken({ phone, name });
      const directRes = NextResponse.json({
        ok: true,
        mode: 'direct_signed_in',
        customer: { phone, name },
        message: `Signed in with +91 ${phone}.`,
      });
      directRes.cookies.delete(CUSTOMER_OTP_CHALLENGE_COOKIE);
      directRes.cookies.set(CUSTOMER_SESSION_COOKIE, sessionToken, {
        httpOnly: true,
        sameSite: 'lax',
        secure: isHttps,
        path: '/',
        maxAge: 30 * 24 * 60 * 60,
      });
      return directRes;
    }

    return NextResponse.json(
      {
        ok: false,
        code: 'OTP_DELIVERY_FAILED',
        error: smsRes.error || 'Unable to send OTP right now. Please try again.',
      },
      { status: 502 }
    );
  }

  const res = NextResponse.json({
    ok: true,
    mode: 'otp_sent',
    phone,
    channel: smsRes.channel || 'sms',
    message: `OTP sent to +91 ${phone}. Check your SMS inbox.`,
  });

  res.cookies.set(CUSTOMER_OTP_CHALLENGE_COOKIE, challengeToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    path: '/',
    maxAge: 10 * 60,
  });

  return res;
}
