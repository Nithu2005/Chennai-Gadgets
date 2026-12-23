import crypto from 'crypto';
import { cookies } from 'next/headers';

export const CUSTOMER_OTP_CHALLENGE_COOKIE = 'cg_otp_challenge';
export const CUSTOMER_SESSION_COOKIE = 'cg_customer_session';

export interface OtpChallengePayload {
  phone: string;
  name: string;
  otpHash: string;
  exp: number;
}

export interface CustomerSessionPayload {
  phone: string;
  name: string;
  exp: number;
}

function getCustomerAuthSecret(): string {
  return (
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.RAZORPAY_KEY_SECRET?.trim() ||
    process.env.ADMIN_SESSION_SECRET?.trim() ||
    process.env.OWNER_PASSWORD?.trim() ||
    'chennai-gadgets-customer-otp-secret'
  );
}

function signBase64Url(bodyB64: string): string {
  return crypto
    .createHmac('sha256', getCustomerAuthSecret())
    .update(bodyB64)
    .digest('base64url');
}

export function hashOtp(phone: string, otp: string): string {
  return crypto
    .createHmac('sha256', getCustomerAuthSecret())
    .update(`${phone}:${otp}`)
    .digest('hex');
}

export function createOtpChallengeToken(params: {
  phone: string;
  name: string;
  otp: string;
  ttlMs?: number;
}): string {
  const payload: OtpChallengePayload = {
    phone: params.phone,
    name: params.name,
    otpHash: hashOtp(params.phone, params.otp),
    exp: Date.now() + (params.ttlMs ?? 10 * 60 * 1000),
  };
  const bodyB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  return `${bodyB64}.${signBase64Url(bodyB64)}`;
}

export function verifyOtpChallengeToken(params: {
  token: string | undefined | null;
  phone: string;
  otp: string;
}): { ok: true; payload: OtpChallengePayload } | { ok: false; error: string } {
  const token = (params.token || '').trim();
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { ok: false, error: 'Please request a new OTP first.' };
  }

  const expectedSig = signBase64Url(parts[0]);
  const sigA = Buffer.from(expectedSig, 'utf8');
  const sigB = Buffer.from(parts[1], 'utf8');
  if (sigA.length !== sigB.length || !crypto.timingSafeEqual(sigA, sigB)) {
    return { ok: false, error: 'OTP session is invalid. Request a new OTP.' };
  }

  let parsed: OtpChallengePayload;
  try {
    parsed = JSON.parse(
      Buffer.from(parts[0], 'base64url').toString('utf8')
    ) as OtpChallengePayload;
  } catch {
    return { ok: false, error: 'Invalid OTP challenge.' };
  }

  if (!parsed.exp || Date.now() > parsed.exp) {
    return { ok: false, error: 'OTP has expired. Please request a new OTP.' };
  }

  if (parsed.phone !== params.phone) {
    return { ok: false, error: 'Mobile number does not match this OTP request.' };
  }

  const providedHash = hashOtp(params.phone, params.otp.trim());
  const hA = Buffer.from(parsed.otpHash, 'utf8');
  const hB = Buffer.from(providedHash, 'utf8');
  if (hA.length !== hB.length || !crypto.timingSafeEqual(hA, hB)) {
    return { ok: false, error: 'Incorrect OTP. Please check and try again.' };
  }

  return { ok: true, payload: parsed };
}

export function createCustomerSessionToken(params: {
  phone: string;
  name?: string;
  ttlMs?: number;
}): string {
  const payload: CustomerSessionPayload = {
    phone: params.phone,
    name: (params.name || '').trim(),
    exp: Date.now() + (params.ttlMs ?? 30 * 24 * 60 * 60 * 1000),
  };
  const bodyB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  return `${bodyB64}.${signBase64Url(bodyB64)}`;
}

export function verifyCustomerSessionToken(
  token: string | undefined | null
): CustomerSessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.trim().split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;

  const expectedSig = signBase64Url(parts[0]);
  const a = Buffer.from(expectedSig, 'utf8');
  const b = Buffer.from(parts[1], 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(parts[0], 'base64url').toString('utf8')
    ) as CustomerSessionPayload;
    if (!parsed || !parsed.exp || Date.now() > parsed.exp) return null;
    if (!/^[6-9][0-9]{9}$/.test(parsed.phone || '')) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function readVerifiedCustomerFromCookies(): CustomerSessionPayload | null {
  try {
    const token = cookies().get(CUSTOMER_SESSION_COOKIE)?.value;
    return verifyCustomerSessionToken(token);
  } catch {
    return null;
  }
}
