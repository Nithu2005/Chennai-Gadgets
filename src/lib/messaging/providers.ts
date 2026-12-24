/**
 * Shared WhatsApp Business Cloud API (Meta) and Indian DLT SMS provider adapters
 * (MSG91 / Fast2SMS), plus E.164 +91XXXXXXXXXX normalization and template substitution.
 */

import { formatINR } from '@/lib/format';
import {
  formatCustomerWhatsAppInvoiceText,
  type OrderInvoiceInput,
} from '@/lib/orders/invoice-and-label';
import { isOnlinePaymentMethod } from '@/lib/pricing';
import { SITE_CONFIG } from '@/lib/siteConfig';

export interface CouponMessageVariables {
  name: string;        // {{1}}
  orderNumber: string; // {{2}}
  couponCode: string;  // {{3}}
  couponValue: string; // {{4}}
  minOrder: string;    // {{5}}
  validTill: string;   // {{6}}
  shopLink: string;    // {{7}}
}

export interface MessagingSendResult {
  ok: boolean;
  skipped?: boolean;
  unconfigured?: boolean;
  channel?: string;
  providerMessageId?: string;
  error?: string;
}

/**
 * Normalize Indian 10-digit mobile numbers to +91XXXXXXXXXX E.164 format.
 * Returns null if the number is not a valid Indian 10-digit mobile [6-9]XXXXXXXXX.
 */
export function normalizeIndianE164Phone(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const digits = raw.replace(/\D/g, '').slice(-10);
  if (!/^[6-9][0-9]{9}$/.test(digits)) return null;
  return `+91${digits}`;
}

export function formatCouponMessageText(
  template: string,
  vars: CouponMessageVariables
): string {
  const base =
    template?.trim() ||
    'Thank you for your order {{2}} at Chennai Gadgets! Use code {{3}} for ₹{{4}} off your next order (min ₹{{5}}, valid till {{6}}). Shop: {{7}}';

  return base
    .replace(/\{\{1\}\}/g, vars.name)
    .replace(/\{\{2\}\}/g, vars.orderNumber)
    .replace(/\{\{3\}\}/g, vars.couponCode)
    .replace(/\{\{4\}\}/g, vars.couponValue)
    .replace(/\{\{5\}\}/g, vars.minOrder)
    .replace(/\{\{6\}\}/g, vars.validTill)
    .replace(/\{\{7\}\}/g, vars.shopLink);
}

/**
 * Send template message via Meta WhatsApp Business Cloud API.
 * Skips quietly if WHATSAPP_* environment variables are not configured.
 */
export async function sendWhatsApp(params: {
  toE164: string;
  vars: CouponMessageVariables;
  templateName?: string;
  templateLang?: string;
}): Promise<MessagingSendResult> {
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || '';
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim() || '';
  const templateName =
    params.templateName?.trim() ||
    process.env.WHATSAPP_TEMPLATE_NAME?.trim() ||
    '';
  const templateLang =
    params.templateLang?.trim() ||
    process.env.WHATSAPP_TEMPLATE_LANG?.trim() ||
    'en';

  if (!phoneNumberId || !accessToken || !templateName) {
    console.info('[WhatsApp channel not configured]');
    return { ok: false, skipped: true, error: 'channel not configured' };
  }

  const cleanPhone = params.toE164.replace(/^\+/, '');
  const orderedVars = [
    params.vars.name,
    params.vars.orderNumber,
    params.vars.couponCode,
    params.vars.couponValue,
    params.vars.minOrder,
    params.vars.validTill,
    params.vars.shopLink,
  ];

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(
      `https://graph.facebook.com/v20.0/${encodeURIComponent(phoneNumberId)}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: cleanPhone,
          type: 'template',
          template: {
            name: templateName,
            language: { code: templateLang },
            components: [
              {
                type: 'body',
                parameters: orderedVars.map((text) => ({
                  type: 'text',
                  text: String(text),
                })),
              },
            ],
          },
        }),
        signal: controller.signal,
      }
    );
    clearTimeout(timer);

    const data = (await res.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string }>;
      error?: { message?: string };
    };

    if (!res.ok) {
      return {
        ok: false,
        error: data.error?.message || `WhatsApp API HTTP ${res.status}`,
      };
    }

    return {
      ok: true,
      providerMessageId: data.messages?.[0]?.id || '',
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'WhatsApp network error',
    };
  }
}

/**
 * Send Indian DLT-compliant SMS via MSG91 or Fast2SMS.
 * Skips quietly if SMS_* environment variables are not configured.
 */
export async function sendSms(params: {
  toE164: string;
  vars: CouponMessageVariables;
  messageText?: string;
}): Promise<MessagingSendResult> {
  const provider = (process.env.SMS_PROVIDER?.trim() || '').toLowerCase();
  const apiKey = process.env.SMS_API_KEY?.trim() || '';
  const senderId = process.env.SMS_SENDER_ID?.trim() || '';
  const dltTemplateId = process.env.SMS_DLT_TEMPLATE_ID?.trim() || '';

  if (!provider || !apiKey || !senderId || !dltTemplateId) {
    console.info('[SMS channel not configured]');
    return { ok: false, skipped: true, error: 'channel not configured' };
  }

  const tenDigits = params.toE164.replace(/\D/g, '').slice(-10);

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    if (provider === 'fast2sms') {
      const varsValues = [
        params.vars.name,
        params.vars.orderNumber,
        params.vars.couponCode,
        params.vars.couponValue,
        params.vars.minOrder,
        params.vars.validTill,
        params.vars.shopLink,
      ].join('|');

      const res = await fetch('https://www.fast2sms.com/dev/bulkV2', {
        method: 'POST',
        headers: {
          authorization: apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          route: 'dlt',
          sender_id: senderId,
          message: dltTemplateId,
          variables_values: varsValues,
          flash: 0,
          numbers: tenDigits,
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      const data = (await res.json().catch(() => ({}))) as {
        return?: boolean;
        request_id?: string;
        message?: string[] | string;
      };
      if (!res.ok || data.return === false) {
        const msg = Array.isArray(data.message)
          ? data.message.join(', ')
          : data.message || `Fast2SMS HTTP ${res.status}`;
        return { ok: false, error: String(msg) };
      }
      return { ok: true, providerMessageId: data.request_id || '' };
    }

    // Default: MSG91 Flow API v5
    const res = await fetch('https://control.msg91.com/api/v5/flow/', {
      method: 'POST',
      headers: {
        authkey: apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        template_id: dltTemplateId,
        sender: senderId,
        short_url: '0',
        recipients: [
          {
            mobiles: `91${tenDigits}`,
            var1: params.vars.name,
            var2: params.vars.orderNumber,
            var3: params.vars.couponCode,
            var4: params.vars.couponValue,
            var5: params.vars.minOrder,
            var6: params.vars.validTill,
            var7: params.vars.shopLink,
            message: params.messageText || '',
          },
        ],
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    const data = (await res.json().catch(() => ({}))) as {
      type?: string;
      request_id?: string;
      message?: string;
    };
    if (!res.ok || data.type === 'error') {
      return {
        ok: false,
        error: data.message || `MSG91 HTTP ${res.status}`,
      };
    }
    return { ok: true, providerMessageId: data.request_id || '' };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'SMS network error',
    };
  }
}

function getOtpSmsConfig() {
  const twoFactorKey = process.env.TWOFACTOR_API_KEY?.trim() || '';
  const fast2smsKey =
    process.env.FAST2SMS_API_KEY?.trim() ||
    ((process.env.SMS_PROVIDER?.trim() || '').toLowerCase() === 'fast2sms'
      ? process.env.SMS_API_KEY?.trim() || ''
      : '');
  const msg91Key =
    process.env.MSG91_AUTH_KEY?.trim() ||
    ((process.env.SMS_PROVIDER?.trim() || '').toLowerCase() === 'msg91'
      ? process.env.SMS_API_KEY?.trim() || ''
      : '');
  const msg91OtpTemplate =
    process.env.MSG91_OTP_TEMPLATE_ID?.trim() ||
    process.env.SMS_OTP_DLT_TEMPLATE_ID?.trim() ||
    '';
  const twilioSid = process.env.TWILIO_ACCOUNT_SID?.trim() || '';
  const twilioToken = process.env.TWILIO_AUTH_TOKEN?.trim() || '';
  const twilioSmsFrom = process.env.TWILIO_FROM_NUMBER?.trim() || '';
  const waPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || '';
  const waToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim() || '';
  const waOtpTemplate = process.env.WHATSAPP_OTP_TEMPLATE_NAME?.trim() || '';

  return {
    twoFactorKey,
    fast2smsKey,
    msg91Key,
    msg91OtpTemplate,
    twilioSid,
    twilioToken,
    twilioSmsFrom,
    waPhoneId,
    waToken,
    waOtpTemplate,
  };
}

/** Returns true when at least one live OTP SMS/WhatsApp provider is configured. */
export function isOtpSmsConfigured(): boolean {
  const cfg = getOtpSmsConfig();
  return Boolean(
    cfg.twoFactorKey ||
      cfg.fast2smsKey ||
      (cfg.msg91Key && cfg.msg91OtpTemplate) ||
      (cfg.twilioSid && cfg.twilioToken && cfg.twilioSmsFrom) ||
      (cfg.waPhoneId && cfg.waToken && cfg.waOtpTemplate)
  );
}

/**
 * Send live 6-digit login OTP to customer mobile number via configured provider
 * (2Factor.in, Fast2SMS OTP/DLT, MSG91 OTP v5, Twilio SMS, or Meta WhatsApp OTP template).
 * Never falls back to displaying OTP on screen.
 */
export async function sendOtpSms(params: {
  phone: string;
  otp: string;
  name?: string;
}): Promise<MessagingSendResult> {
  const tenDigits = params.phone.replace(/\D/g, '').slice(-10);
  if (!/^[6-9][0-9]{9}$/.test(tenDigits)) {
    return { ok: false, error: 'Invalid 10-digit Indian mobile number.' };
  }

  const cfg = getOtpSmsConfig();

  // 0) 2Factor.in Indian SMS OTP (https://2factor.in — easy API-key OTP delivery)
  const twoFactorKey = cfg.twoFactorKey;
  if (twoFactorKey) {
    try {
      const tpl = process.env.TWOFACTOR_OTP_TEMPLATE?.trim() || '';
      const url = tpl
        ? `https://2factor.in/API/V1/${encodeURIComponent(twoFactorKey)}/SMS/+91${tenDigits}/${encodeURIComponent(params.otp)}/${encodeURIComponent(tpl)}`
        : `https://2factor.in/API/V1/${encodeURIComponent(twoFactorKey)}/SMS/+91${tenDigits}/${encodeURIComponent(params.otp)}`;
      const res = await fetch(url, { method: 'GET' });
      const data = (await res.json().catch(() => ({}))) as {
        Status?: string;
        Details?: string;
      };
      if (!res.ok || String(data.Status || '').toLowerCase() !== 'success') {
        return {
          ok: false,
          channel: '2factor',
          error: data.Details || `2Factor HTTP ${res.status}`,
        };
      }
      return {
        ok: true,
        channel: '2factor',
        providerMessageId: data.Details || '',
      };
    } catch (err) {
      return {
        ok: false,
        channel: '2factor',
        error: err instanceof Error ? err.message : '2Factor network error',
      };
    }
  }

  // 1) Fast2SMS (dedicated FAST2SMS_API_KEY or SMS_PROVIDER=fast2sms)
  const fast2smsKey =
    process.env.FAST2SMS_API_KEY?.trim() ||
    ((process.env.SMS_PROVIDER?.trim() || '').toLowerCase() === 'fast2sms'
      ? process.env.SMS_API_KEY?.trim() || ''
      : '');
  if (fast2smsKey) {
    try {
      const senderId = process.env.SMS_SENDER_ID?.trim() || '';
      const dltTemplateId = process.env.SMS_OTP_DLT_TEMPLATE_ID?.trim() || '';
      const payload =
        senderId && dltTemplateId
          ? {
              route: 'dlt',
              sender_id: senderId,
              message: dltTemplateId,
              variables_values: params.otp,
              flash: 0,
              numbers: tenDigits,
            }
          : {
              route: 'otp',
              variables_values: params.otp,
              flash: 0,
              numbers: tenDigits,
            };

      const res = await fetch('https://www.fast2sms.com/dev/bulkV2', {
        method: 'POST',
        headers: {
          authorization: fast2smsKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        return?: boolean;
        request_id?: string;
        message?: string[] | string;
      };
      if (!res.ok || data.return === false) {
        const msg = Array.isArray(data.message)
          ? data.message.join(', ')
          : data.message || `Fast2SMS HTTP ${res.status}`;
        return { ok: false, channel: 'fast2sms', error: String(msg) };
      }
      return {
        ok: true,
        channel: 'fast2sms',
        providerMessageId: data.request_id || '',
      };
    } catch (err) {
      return {
        ok: false,
        channel: 'fast2sms',
        error: err instanceof Error ? err.message : 'Fast2SMS network error',
      };
    }
  }

  // 2) MSG91 OTP API v5
  const msg91Key =
    process.env.MSG91_AUTH_KEY?.trim() ||
    ((process.env.SMS_PROVIDER?.trim() || '').toLowerCase() === 'msg91'
      ? process.env.SMS_API_KEY?.trim() || ''
      : '');
  const msg91OtpTemplate =
    process.env.MSG91_OTP_TEMPLATE_ID?.trim() ||
    process.env.SMS_OTP_DLT_TEMPLATE_ID?.trim() ||
    '';
  if (msg91Key && msg91OtpTemplate) {
    try {
      const res = await fetch('https://control.msg91.com/api/v5/otp', {
        method: 'POST',
        headers: {
          authkey: msg91Key,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          template_id: msg91OtpTemplate,
          mobile: `91${tenDigits}`,
          otp: params.otp,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        type?: string;
        request_id?: string;
        message?: string;
      };
      if (!res.ok || data.type === 'error') {
        return {
          ok: false,
          channel: 'msg91',
          error: data.message || `MSG91 HTTP ${res.status}`,
        };
      }
      return {
        ok: true,
        channel: 'msg91',
        providerMessageId: data.request_id || '',
      };
    } catch (err) {
      return {
        ok: false,
        channel: 'msg91',
        error: err instanceof Error ? err.message : 'MSG91 network error',
      };
    }
  }

  // 3) Twilio SMS
  const twilioSid = process.env.TWILIO_ACCOUNT_SID?.trim() || '';
  const twilioToken = process.env.TWILIO_AUTH_TOKEN?.trim() || '';
  const twilioSmsFrom = process.env.TWILIO_FROM_NUMBER?.trim() || '';
  if (twilioSid && twilioToken && twilioSmsFrom) {
    try {
      const auth = Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64');
      const form = new URLSearchParams({
        To: `+91${tenDigits}`,
        From: twilioSmsFrom,
        Body: `${params.otp} is your ${SITE_CONFIG.name} verification OTP. Valid for 10 minutes.`,
      });
      const res = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twilioSid)}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        sid?: string;
        message?: string;
      };
      if (!res.ok) {
        return {
          ok: false,
          channel: 'twilio_sms',
          error: data.message || `Twilio HTTP ${res.status}`,
        };
      }
      return {
        ok: true,
        channel: 'twilio_sms',
        providerMessageId: data.sid || '',
      };
    } catch (err) {
      return {
        ok: false,
        channel: 'twilio_sms',
        error: err instanceof Error ? err.message : 'Twilio network error',
      };
    }
  }

  // 4) Meta WhatsApp Cloud API OTP authentication template
  const waPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || '';
  const waToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim() || '';
  const waOtpTemplate = process.env.WHATSAPP_OTP_TEMPLATE_NAME?.trim() || '';
  if (waPhoneId && waToken && waOtpTemplate) {
    try {
      const res = await fetch(
        `https://graph.facebook.com/v20.0/${encodeURIComponent(waPhoneId)}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${waToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: `91${tenDigits}`,
            type: 'template',
            template: {
              name: waOtpTemplate,
              language: {
                code: process.env.WHATSAPP_TEMPLATE_LANG?.trim() || 'en',
              },
              components: [
                {
                  type: 'body',
                  parameters: [{ type: 'text', text: params.otp }],
                },
              ],
            },
          }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        messages?: Array<{ id?: string }>;
        error?: { message?: string };
      };
      if (!res.ok) {
        return {
          ok: false,
          channel: 'whatsapp_otp',
          error: data.error?.message || `WhatsApp OTP HTTP ${res.status}`,
        };
      }
      return {
        ok: true,
        channel: 'whatsapp_otp',
        providerMessageId: data.messages?.[0]?.id || '',
      };
    } catch (err) {
      return {
        ok: false,
        channel: 'whatsapp_otp',
        error: err instanceof Error ? err.message : 'WhatsApp OTP network error',
      };
    }
  }

  return {
    ok: false,
    skipped: true,
    unconfigured: true,
    error:
      'OTP SMS service is not configured yet. Add FAST2SMS_API_KEY (or MSG91 / Twilio / WhatsApp OTP API keys) in Vercel Environment Variables.',
  };
}

/**
 * Automatically dispatches the formatted order invoice to the customer's WhatsApp
 * right after payment verification / COD placement via Meta WhatsApp Cloud API or Twilio WhatsApp.
 */
export async function sendAutomaticCustomerWhatsAppInvoice(
  order: OrderInvoiceInput
): Promise<MessagingSendResult> {
  const tenDigits = String(order.customer_phone || '')
    .replace(/\D/g, '')
    .slice(-10);
  if (!/^[6-9][0-9]{9}$/.test(tenDigits)) {
    return { ok: false, skipped: true, error: 'invalid_customer_phone' };
  }

  const invoiceText = formatCustomerWhatsAppInvoiceText(order);

  // 1) Meta WhatsApp Business Cloud API
  const waPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || '';
  const waToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim() || '';
  if (waPhoneId && waToken) {
    const invoiceTemplate =
      process.env.WHATSAPP_INVOICE_TEMPLATE_NAME?.trim() || '';
    const isOnline = isOnlinePaymentMethod(order.payment_method);
    const totalAmount = order.total_amount ?? order.total ?? 0;
    const itemSummary = (order.items || [])
      .map((i) => `${i.name} x${i.quantity}`)
      .join(', ')
      .slice(0, 220);

    try {
      const bodyPayload = invoiceTemplate
        ? {
            messaging_product: 'whatsapp',
            to: `91${tenDigits}`,
            type: 'template',
            template: {
              name: invoiceTemplate,
              language: {
                code: process.env.WHATSAPP_TEMPLATE_LANG?.trim() || 'en',
              },
              components: [
                {
                  type: 'body',
                  parameters: [
                    { type: 'text', text: order.customer_name || 'Customer' },
                    { type: 'text', text: order.order_number },
                    { type: 'text', text: formatINR(totalAmount) },
                    {
                      type: 'text',
                      text: isOnline ? 'Paid Online' : 'Cash on Delivery',
                    },
                    { type: 'text', text: itemSummary || 'Gadgets' },
                    {
                      type: 'text',
                      text: `${SITE_CONFIG.siteUrl}/track-order?order=${encodeURIComponent(order.order_number)}`,
                    },
                  ],
                },
              ],
            },
          }
        : {
            messaging_product: 'whatsapp',
            to: `91${tenDigits}`,
            type: 'text',
            text: { preview_url: false, body: invoiceText },
          };

      const res = await fetch(
        `https://graph.facebook.com/v20.0/${encodeURIComponent(waPhoneId)}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${waToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(bodyPayload),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        messages?: Array<{ id?: string }>;
        error?: { message?: string };
      };
      if (!res.ok) {
        return {
          ok: false,
          channel: 'meta_whatsapp',
          error: data.error?.message || `Meta WhatsApp HTTP ${res.status}`,
        };
      }
      return {
        ok: true,
        channel: 'meta_whatsapp',
        providerMessageId: data.messages?.[0]?.id || '',
      };
    } catch (err) {
      return {
        ok: false,
        channel: 'meta_whatsapp',
        error: err instanceof Error ? err.message : 'Meta WhatsApp error',
      };
    }
  }

  // 2) Twilio WhatsApp Business API
  const twilioSid = process.env.TWILIO_ACCOUNT_SID?.trim() || '';
  const twilioToken = process.env.TWILIO_AUTH_TOKEN?.trim() || '';
  const twilioWaFrom = process.env.TWILIO_WHATSAPP_FROM?.trim() || '';
  if (twilioSid && twilioToken && twilioWaFrom) {
    try {
      const auth = Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64');
      const fromFormatted = twilioWaFrom.startsWith('whatsapp:')
        ? twilioWaFrom
        : `whatsapp:${twilioWaFrom}`;
      const form = new URLSearchParams({
        To: `whatsapp:+91${tenDigits}`,
        From: fromFormatted,
        Body: invoiceText,
      });
      const res = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twilioSid)}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        sid?: string;
        message?: string;
      };
      if (!res.ok) {
        return {
          ok: false,
          channel: 'twilio_whatsapp',
          error: data.message || `Twilio WhatsApp HTTP ${res.status}`,
        };
      }
      return {
        ok: true,
        channel: 'twilio_whatsapp',
        providerMessageId: data.sid || '',
      };
    } catch (err) {
      return {
        ok: false,
        channel: 'twilio_whatsapp',
        error: err instanceof Error ? err.message : 'Twilio WhatsApp error',
      };
    }
  }

  return {
    ok: false,
    skipped: true,
    unconfigured: true,
    error:
      'Automatic WhatsApp invoice requires WHATSAPP_PHONE_NUMBER_ID + WHATSAPP_ACCESS_TOKEN or TWILIO_WHATSAPP_FROM credentials.',
  };
}

/**
 * Automatically sends an SMS order + invoice confirmation to the customer's ordered mobile number
 * when Fast2SMS, MSG91, or Twilio SMS credentials are configured.
 */
export async function sendAutomaticCustomerSmsConfirmation(
  order: OrderInvoiceInput
): Promise<MessagingSendResult> {
  const tenDigits = String(order.customer_phone || '')
    .replace(/\D/g, '')
    .slice(-10);
  if (!/^[6-9][0-9]{9}$/.test(tenDigits)) {
    return { ok: false, skipped: true, error: 'invalid_customer_phone' };
  }

  const totalAmount = order.total_amount ?? order.total ?? 0;
  const isOnline = isOnlinePaymentMethod(order.payment_method);
  const invoiceUrl = `${SITE_CONFIG.siteUrl}/order/${encodeURIComponent(order.order_number)}`;
  const bodyText = `Chennai Gadgets: Order ${order.order_number} confirmed (${isOnline ? 'Paid' : 'COD'} ${formatINR(totalAmount)}). Invoice & track: ${invoiceUrl}`;

  const twilioSid = process.env.TWILIO_ACCOUNT_SID?.trim() || '';
  const twilioToken = process.env.TWILIO_AUTH_TOKEN?.trim() || '';
  const twilioSmsFrom = process.env.TWILIO_FROM_NUMBER?.trim() || '';
  if (twilioSid && twilioToken && twilioSmsFrom) {
    try {
      const auth = Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64');
      const form = new URLSearchParams({
        To: `+91${tenDigits}`,
        From: twilioSmsFrom,
        Body: bodyText,
      });
      const res = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twilioSid)}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        sid?: string;
        message?: string;
      };
      if (!res.ok) {
        return {
          ok: false,
          channel: 'twilio_sms',
          error: data.message || `Twilio SMS HTTP ${res.status}`,
        };
      }
      return {
        ok: true,
        channel: 'twilio_sms',
        providerMessageId: data.sid || '',
      };
    } catch (err) {
      return {
        ok: false,
        channel: 'twilio_sms',
        error: err instanceof Error ? err.message : 'Twilio SMS error',
      };
    }
  }

  const smsOrderTemplate = process.env.SMS_ORDER_DLT_TEMPLATE_ID?.trim() || '';
  const fast2smsKey =
    process.env.FAST2SMS_API_KEY?.trim() ||
    ((process.env.SMS_PROVIDER?.trim() || '').toLowerCase() === 'fast2sms'
      ? process.env.SMS_API_KEY?.trim() || ''
      : '');
  const senderId = process.env.SMS_SENDER_ID?.trim() || '';
  if (fast2smsKey && senderId && smsOrderTemplate) {
    try {
      const res = await fetch('https://www.fast2sms.com/dev/bulkV2', {
        method: 'POST',
        headers: {
          authorization: fast2smsKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          route: 'dlt',
          sender_id: senderId,
          message: smsOrderTemplate,
          variables_values: `${order.order_number}|${formatINR(totalAmount)}|${invoiceUrl}`,
          flash: 0,
          numbers: tenDigits,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        return?: boolean;
        request_id?: string;
        message?: string[] | string;
      };
      if (!res.ok || data.return === false) {
        return {
          ok: false,
          channel: 'fast2sms',
          error: Array.isArray(data.message)
            ? data.message.join(', ')
            : String(data.message || `Fast2SMS HTTP ${res.status}`),
        };
      }
      return {
        ok: true,
        channel: 'fast2sms',
        providerMessageId: data.request_id || '',
      };
    } catch (err) {
      return {
        ok: false,
        channel: 'fast2sms',
        error: err instanceof Error ? err.message : 'Fast2SMS error',
      };
    }
  }

  return {
    ok: false,
    skipped: true,
    unconfigured: true,
    error: 'Order confirmation SMS gateway not configured.',
  };
}
