import { afterEach, describe, expect, it } from 'vitest';
import {
  createCustomerSessionToken,
  createOtpChallengeToken,
  verifyCustomerSessionToken,
  verifyOtpChallengeToken,
} from './customer-otp';
import { isOtpSmsConfigured } from '../messaging/providers';

const ENV_KEYS = [
  'TWOFACTOR_API_KEY',
  'FAST2SMS_API_KEY',
  'SMS_PROVIDER',
  'SMS_API_KEY',
  'MSG91_AUTH_KEY',
  'MSG91_OTP_TEMPLATE_ID',
  'SMS_OTP_DLT_TEMPLATE_ID',
  'TWILIO_ACCOUNT_SID',
  'TWILIO_AUTH_TOKEN',
  'TWILIO_FROM_NUMBER',
  'WHATSAPP_PHONE_NUMBER_ID',
  'WHATSAPP_ACCESS_TOKEN',
  'WHATSAPP_OTP_TEMPLATE_NAME',
] as const;

const savedEnv: Record<string, string | undefined> = {};
for (const key of ENV_KEYS) {
  savedEnv[key] = process.env[key];
}

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = savedEnv[key];
    }
  }
});

describe('isOtpSmsConfigured', () => {
  it('returns false when no SMS/OTP provider keys are set', () => {
    for (const key of ENV_KEYS) delete process.env[key];
    expect(isOtpSmsConfigured()).toBe(false);
  });

  it('returns true when TWOFACTOR_API_KEY or FAST2SMS_API_KEY is set', () => {
    for (const key of ENV_KEYS) delete process.env[key];
    process.env.TWOFACTOR_API_KEY = 'test-2f-key';
    expect(isOtpSmsConfigured()).toBe(true);

    delete process.env.TWOFACTOR_API_KEY;
    process.env.FAST2SMS_API_KEY = 'test-f2s-key';
    expect(isOtpSmsConfigured()).toBe(true);
  });
});

describe('customer OTP and session tokens', () => {
  it('verifies matching challenge token and rejects wrong OTP', () => {
    const token = createOtpChallengeToken({
      phone: '9876543210',
      name: 'Nithika',
      otp: '482910',
    });

    const okRes = verifyOtpChallengeToken({
      token,
      phone: '9876543210',
      otp: '482910',
    });
    expect(okRes.ok).toBe(true);

    const badRes = verifyOtpChallengeToken({
      token,
      phone: '9876543210',
      otp: '111111',
    });
    expect(badRes.ok).toBe(false);
  });

  it('round-trips customer session token for valid phone', () => {
    const token = createCustomerSessionToken({
      phone: '7358890415',
      name: 'Nithika M',
    });
    const parsed = verifyCustomerSessionToken(token);
    expect(parsed?.phone).toBe('7358890415');
    expect(parsed?.name).toBe('Nithika M');
  });
});
