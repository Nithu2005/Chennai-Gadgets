import { NextResponse } from 'next/server';
import {
  CUSTOMER_SESSION_COOKIE,
  readVerifiedCustomerFromCookies,
} from '@/lib/auth/customer-otp';
import { isOtpSmsConfigured } from '@/lib/messaging/providers';

export async function GET() {
  const verified = readVerifiedCustomerFromCookies();
  return NextResponse.json({
    customer: verified ? { phone: verified.phone, name: verified.name } : null,
    smsConfigured: isOtpSmsConfigured(),
  });
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(CUSTOMER_SESSION_COOKIE);
  return res;
}
