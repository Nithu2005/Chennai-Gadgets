/**
 * Shared WhatsApp Business Cloud API (Meta) and Indian DLT SMS provider adapters
 * (MSG91 / Fast2SMS), plus E.164 +91XXXXXXXXXX normalization and template substitution.
 */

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
