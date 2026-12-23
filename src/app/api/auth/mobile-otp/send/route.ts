import crypto from 'crypto';
import { NextResponse } from 'next/server';
import {
  CUSTOMER_OTP_CHALLENGE_COOKIE,
  createOtpChallengeToken,
} from '@/lib/auth/customer-otp';
import { sendSms } from '@/lib/messaging/providers';
import { enforceKeyedRateLimit, extractClientIp } from '@/lib/orders/server';
import { SITE_CONFIG } from '@/lib/siteConfig';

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

  // Attempt live DLT SMS if configured (optional). If unconfigured, return instant demo OTP
  // cleanly inside the login dialog so customers can verify immediately without a dead end.
  let smsSent = false;
  try {
    const smsRes = await sendSms({
      toE164: `+91${phone}`,
      vars: {
        name: name || 'Customer',
        orderNumber: 'LOGIN',
        couponCode: otp,
        couponValue: otp,
        minOrder: '0',
        validTill: '10 mins',
        shopLink: SITE_CONFIG.siteUrl,
      },
      messageText: `${otp} is your OTP to sign in to ${SITE_CONFIG.name}. Valid for 10 minutes.`,
    });
    smsSent = Boolean(smsRes.ok);
  } catch {
    smsSent = false;
  }

  const res = NextResponse.json({
    ok: true,
    phone,
    smsSent,
    previewOtp: smsSent ? undefined : otp,
    message: smsSent
      ? `OTP sent via SMS to +91 ${phone}.`
      : `Verification OTP generated for +91 ${phone}.`,
  });

  const isHttps =
    request.headers.get('x-forwarded-proto') === 'https' ||
    request.url.startsWith('https://');

  res.cookies.set(CUSTOMER_OTP_CHALLENGE_COOKIE, challengeToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    path: '/',
    maxAge: 10 * 60,
  });

  return res;
}
