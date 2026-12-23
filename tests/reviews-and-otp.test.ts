import { describe, expect, it } from 'vitest';
import {
  createCustomerSessionToken,
  createOtpChallengeToken,
  verifyCustomerSessionToken,
  verifyOtpChallengeToken,
} from '@/lib/auth/customer-otp';
import {
  sendAutomaticCustomerWhatsAppInvoice,
  sendOtpSms,
} from '@/lib/messaging/providers';
import {
  MAX_REVIEW_PHOTOS,
  parseReviewPhotoUrls,
  serializeReviewPhotoUrls,
} from '@/lib/reviews/photos';

describe('Review Photos Serialization & Parsing', () => {
  it('supports single URL, multi-URL JSON array, and filters unsafe protocols', () => {
    expect(parseReviewPhotoUrls('')).toEqual([]);
    expect(parseReviewPhotoUrls('https://example.com/p1.webp')).toEqual([
      'https://example.com/p1.webp',
    ]);
    expect(parseReviewPhotoUrls('javascript:alert(1)')).toEqual([]);

    const serializedOne = serializeReviewPhotoUrls([
      'https://cdn.example.com/a.webp',
    ]);
    expect(serializedOne).toBe('https://cdn.example.com/a.webp');

    const serializedMany = serializeReviewPhotoUrls([
      'https://cdn.example.com/1.webp',
      'https://cdn.example.com/2.webp',
      'https://cdn.example.com/3.webp',
      'https://cdn.example.com/4.webp',
      'https://cdn.example.com/5.webp',
    ]);
    const parsedMany = parseReviewPhotoUrls(serializedMany);
    expect(parsedMany).toHaveLength(MAX_REVIEW_PHOTOS);
    expect(parsedMany[0]).toBe('https://cdn.example.com/1.webp');
    expect(parsedMany[3]).toBe('https://cdn.example.com/4.webp');
  });
});

describe('Customer Mobile OTP Challenge & Session Tokens', () => {
  it('verifies valid OTP and rejects wrong phone, wrong OTP, or expired challenge', () => {
    const token = createOtpChallengeToken({
      phone: '9876543210',
      name: 'Ravi',
      otp: '482910',
    });

    const valid = verifyOtpChallengeToken({
      token,
      phone: '9876543210',
      otp: '482910',
    });
    expect(valid.ok).toBe(true);

    const wrongOtp = verifyOtpChallengeToken({
      token,
      phone: '9876543210',
      otp: '111111',
    });
    expect(wrongOtp.ok).toBe(false);

    const wrongPhone = verifyOtpChallengeToken({
      token,
      phone: '9876500000',
      otp: '482910',
    });
    expect(wrongPhone.ok).toBe(false);

    const expired = createOtpChallengeToken({
      phone: '9876543210',
      name: 'Ravi',
      otp: '482910',
      ttlMs: -1000,
    });
    expect(
      verifyOtpChallengeToken({ token: expired, phone: '9876543210', otp: '482910' })
        .ok
    ).toBe(false);
  });

  it('signs and verifies 30-day customer session cookies safely', () => {
    const sess = createCustomerSessionToken({
      phone: '9876543210',
      name: 'Anitha',
    });
    const decoded = verifyCustomerSessionToken(sess);
    expect(decoded?.phone).toBe('9876543210');
    expect(decoded?.name).toBe('Anitha');

    expect(verifyCustomerSessionToken(`${sess}tamper`)).toBeNull();
  });

  it('requires real SMS / WhatsApp API credentials instead of returning fake OTP or skipping silently with wrong error', async () => {
    const otpRes = await sendOtpSms({
      phone: '9876543210',
      otp: '123456',
      name: 'Test',
    });
    expect(otpRes.ok).toBe(false);
    expect(otpRes.unconfigured).toBe(true);

    const waRes = await sendAutomaticCustomerWhatsAppInvoice({
      order_number: 'CG-10001',
      created_at: '2026-12-23T15:00:00.000Z',
      customer_name: 'Test Buyer',
      customer_phone: '9876543210',
      shipping_address: '10 Gandhi St',
      city: 'Chennai',
      state: 'Tamil Nadu',
      pincode: '600078',
      items: [
        {
          product_id: '11111111-1111-4111-8111-111111111111',
          name: 'Watch',
          price: 800,
          quantity: 1,
          image_url: '/categories/women-watches.webp',
          category: "Women's Watches",
        },
      ],
      subtotal: 800,
      total_amount: 600,
      payment_method: 'online',
      payment_status: 'paid',
      order_status: 'confirmed',
    });
    expect(waRes.ok).toBe(false);
    expect(waRes.skipped).toBe(true);
    expect(waRes.unconfigured).toBe(true);
  });
});
