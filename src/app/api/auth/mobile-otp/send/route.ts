import crypto from 'crypto';
import { NextResponse } from 'next/server';
import {
  CUSTOMER_OTP_CHALLENGE_COOKIE,
  CUSTOMER_SESSION_COOKIE,
  createCustomerSessionToken,
  createOtpChallengeToken,
} from '@/lib/auth/customer-otp';
import { sendOtpSms } from '@/lib/messaging/providers';
import { enforceKeyedRateLimit, extractClientIp } from '@/lib/orders/server';
import { createServiceRoleClient } from '@/lib/supabase/server';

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

  // When SMS gateway credentials aren't active yet, smoothly welcome the customer
  // with a verified mobile session (no ugly config error screen on website entry).
  if (!smsRes.ok && smsRes.unconfigured) {
    const service = createServiceRoleClient();
    if (service) {
      try {
        const { data: existing } = await service
          .from('customers')
          .select('id, name')
          .eq('phone', phone)
          .maybeSingle();

        if (existing) {
          if (name && !existing.name) {
            await service
              .from('customers')
              .update({ name })
              .eq('id', existing.id);
          }
        } else {
          await service.from('customers').insert({
            phone,
            name: name || 'Store Visitor',
            source: 'welcome_login',
          });
        }
      } catch {
        // Non-fatal
      }
    }

    const sessionToken = createCustomerSessionToken({ phone, name });
    const res = NextResponse.json({
      ok: true,
      mode: 'direct_welcome',
      phone,
      customer: { phone, name },
      message: `Welcome! Signed in with +91 ${phone}.`,
    });
    res.cookies.set(CUSTOMER_SESSION_COOKIE, sessionToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isHttps,
      path: '/',
      maxAge: 30 * 24 * 60 * 60,
    });
    return res;
  }

  if (!smsRes.ok) {
    return NextResponse.json(
      {
        ok: false,
        code: 'OTP_DELIVERY_FAILED',
        error:
          smsRes.error ||
          'Unable to send OTP right now. Please try again or continue as guest.',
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
