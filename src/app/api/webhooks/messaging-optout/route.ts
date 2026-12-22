import { NextResponse } from 'next/server';
import { createServiceRoleClient } from '@/lib/supabase/server';

/**
 * Inbound WhatsApp / SMS webhook handler for customer opt-outs (e.g. replying "STOP").
 * Optional shared secret check via WHATSAPP_WEBHOOK_VERIFY_TOKEN / MESSAGING_WEBHOOK_SECRET.
 */
export async function GET(request: Request) {
  // Meta WhatsApp Webhook Verification Handshake
  const url = new URL(request.url);
  const mode = url.searchParams.get('hub.mode');
  const token = url.searchParams.get('hub.verify_token');
  const challenge = url.searchParams.get('hub.challenge');
  const expected =
    process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN?.trim() ||
    process.env.MESSAGING_WEBHOOK_SECRET?.trim() ||
    '';

  if (mode === 'subscribe' && expected && token === expected && challenge) {
    return new Response(challenge, { status: 200 });
  }
  return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
}

export async function POST(request: Request) {
  const secret = process.env.MESSAGING_WEBHOOK_SECRET?.trim() || '';
  if (secret) {
    const provided =
      request.headers.get('x-webhook-secret')?.trim() ||
      new URL(request.url).searchParams.get('secret')?.trim() ||
      '';
    if (provided !== secret) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
  }

  const candidatePhones: string[] = [];

  // Generic / DLT SMS inbound STOP format: { phone, text }
  if (typeof body.phone === 'string' && typeof body.text === 'string') {
    if (/\bstop\b/i.test(body.text)) {
      candidatePhones.push(body.phone);
    }
  }

  // Meta WhatsApp Cloud API inbound message format
  const entry = Array.isArray(body.entry) ? body.entry : [];
  for (const e of entry) {
    const changes = Array.isArray((e as Record<string, unknown>)?.changes)
      ? ((e as Record<string, unknown>).changes as Array<Record<string, unknown>>)
      : [];
    for (const c of changes) {
      const value = c?.value as Record<string, unknown> | undefined;
      const messages = Array.isArray(value?.messages)
        ? (value.messages as Array<Record<string, unknown>>)
        : [];
      for (const m of messages) {
        const textBody = String((m?.text as Record<string, unknown>)?.body || '');
        const from = String(m?.from || '');
        if (from && /\bstop\b/i.test(textBody)) {
          candidatePhones.push(from);
        }
      }
    }
  }

  if (candidatePhones.length === 0) {
    return NextResponse.json({ ok: true, optedOutCount: 0 });
  }

  const service = createServiceRoleClient();
  if (!service) {
    return NextResponse.json({ ok: true, optedOutCount: 0 });
  }

  let count = 0;
  for (const raw of candidatePhones) {
    const tenDigits = raw.replace(/\D/g, '').slice(-10);
    if (!/^[6-9][0-9]{9}$/.test(tenDigits)) continue;
    await service
      .from('customers')
      .update({ opted_out: true })
      .eq('phone', tenDigits);
    count += 1;
  }

  return NextResponse.json({ ok: true, optedOutCount: count });
}
