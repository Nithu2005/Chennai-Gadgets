import { describe, expect, it } from 'vitest';
import {
  buildCustomerWhatsAppInvoiceHref,
  buildStandaloneInvoiceHtml,
  formatCustomerWhatsAppInvoiceText,
  formatSellerShippingLabelText,
} from '@/lib/orders/invoice-and-label';
import { sendAutomaticCustomerSmsConfirmation } from '@/lib/messaging/providers';
import { isEmailDeliveryConfigured } from '@/lib/email';
import type { OrderRecord } from '@/types/store';

const SAMPLE_ORDER: OrderRecord = {
  id: '99999999-9999-4999-8999-999999999999',
  order_number: 'CG-10025',
  customer_id: null,
  user_id: null,
  customer_name: 'Priya Krishnan',
  customer_phone: '9876543210',
  customer_email: 'priya@example.com',
  shipping_address: 'No. 14, Gandhi Street, Nesapakkam',
  city: 'Chennai',
  state: 'Tamil Nadu',
  pincode: '600078',
  items: [
    {
      product_id: '11111111-1111-4111-8111-111111111111',
      name: 'Luxury Rose Gold Watch',
      price: 800,
      prepaid_price: 600,
      quantity: 1,
      image_url: '/categories/women-watches.webp',
      category: "Women's Watches",
    },
    {
      product_id: '22222222-2222-4222-8222-222222222222',
      name: 'TWS Pro Earbuds',
      price: 400,
      prepaid_price: 300,
      quantity: 2,
      image_url: '/categories/earbuds-headphones.webp',
      category: 'Earbuds',
    },
  ],
  subtotal: 1600,
  coupon_code: '',
  prepaid_discount: 400,
  coupon_discount: 0,
  discount_amount: 400,
  shipping_charge: 0,
  delivery_charge: 0,
  total_amount: 1200,
  total: 1200,
  payment_method: 'online',
  payment_status: 'paid',
  order_status: 'confirmed',
  razorpay_order_id: 'order_test123',
  razorpay_payment_id: 'pay_test123',
  tracking_number: '',
  courier_name: '',
  owner_notes: '',
  estimated_delivery_date: 'Sat, 26 Dec',
  marketing_consent: false,
  notified_at: null,
  created_at: '2026-12-23T13:30:00.000Z',
};

describe('Customer WhatsApp Invoice & Seller Shipping Label', () => {
  it('formats full itemized customer invoice for WhatsApp', () => {
    const invoice = formatCustomerWhatsAppInvoiceText(
      SAMPLE_ORDER,
      'https://chennai-gadgets.vercel.app'
    );
    expect(invoice).toContain('CHENNAI GADGETS — ORDER INVOICE');
    expect(invoice).toContain('CG-10025');
    expect(invoice).toContain('Luxury Rose Gold Watch × 1');
    expect(invoice).toContain('TWS Pro Earbuds × 2');
    expect(invoice).toContain('PAID ONLINE');
    expect(invoice).toContain('Grand Total: ₹1,200');
    expect(invoice).toContain('Sat, 26 Dec');
    expect(invoice).toContain('600078');
  });

  it('builds valid WhatsApp invoice links for mobile and desktop', () => {
    const desktop = buildCustomerWhatsAppInvoiceHref(SAMPLE_ORDER, {
      isMobile: false,
    });
    const mobile = buildCustomerWhatsAppInvoiceHref(SAMPLE_ORDER, {
      isMobile: true,
    });
    expect(desktop.startsWith('https://api.whatsapp.com/send?phone=919876543210&text=')).toBe(
      true
    );
    expect(mobile.startsWith('whatsapp://send?phone=919876543210&text=')).toBe(
      true
    );
  });

  it('formats courier-ready seller shipping label for Prepaid and COD orders', () => {
    const prepaidLabel = formatSellerShippingLabelText(SAMPLE_ORDER);
    expect(prepaidLabel).toContain('TO:');
    expect(prepaidLabel).toContain('PRIYA KRISHNAN');
    expect(prepaidLabel).toContain('Chennai - 600078');
    expect(prepaidLabel).toContain('Mobile: 9876543210');
    expect(prepaidLabel).toContain('PREPAID (DO NOT COLLECT CASH)');
    expect(prepaidLabel).toContain('FROM: Chennai Gadgets');

    const codLabel = formatSellerShippingLabelText({
      ...SAMPLE_ORDER,
      payment_method: 'cod',
      payment_status: 'cod_pending',
      total_amount: 1690,
    });
    expect(codLabel).toContain('COD - COLLECT ₹1,690');
  });

  it('detects SMTP or Resend email readiness cleanly', () => {
    const prevSmtpUser = process.env.SMTP_USER;
    const prevSmtpPass = process.env.SMTP_PASS;
    const prevResend = process.env.RESEND_API_KEY;

    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;
    delete process.env.RESEND_API_KEY;
    expect(isEmailDeliveryConfigured()).toBe(false);

    process.env.SMTP_USER = 'chennaigadgets4u@gmail.com';
    process.env.SMTP_PASS = 'abcd efgh ijkl mnop';
    expect(isEmailDeliveryConfigured()).toBe(true);

    if (prevSmtpUser !== undefined) process.env.SMTP_USER = prevSmtpUser;
    else delete process.env.SMTP_USER;
    if (prevSmtpPass !== undefined) process.env.SMTP_PASS = prevSmtpPass;
    else delete process.env.SMTP_PASS;
    if (prevResend !== undefined) process.env.RESEND_API_KEY = prevResend;
    else delete process.env.RESEND_API_KEY;
  });

  it('builds standalone downloadable invoice HTML with customer ordered phone & totals', () => {
    const html = buildStandaloneInvoiceHtml(SAMPLE_ORDER);
    expect(html).toContain('RETAIL INVOICE');
    expect(html).toContain('CG-10025');
    expect(html).toContain('+91 9876543210');
    expect(html).toContain('Luxury Rose Gold Watch');
    expect(html).toContain('₹1,200');
  });

  it('skips SMS order confirmation gracefully when no SMS provider keys exist', async () => {
    const res = await sendAutomaticCustomerSmsConfirmation(SAMPLE_ORDER);
    expect(res.ok).toBe(false);
    expect(res.skipped).toBe(true);
  });
});
