import { NextResponse } from 'next/server';
import { sendContactMessageEmailToOwner } from '@/lib/email';
import { enforceKeyedRateLimit, extractClientIp } from '@/lib/orders/server';
import { createServiceRoleClient } from '@/lib/supabase/server';

export async function POST(request: Request) {
  let body: {
    name?: unknown;
    phone?: unknown;
    message?: unknown;
    website?: unknown; // honeypot
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 });
  }

  // Silent honeypot drop for bots
  if (typeof body.website === 'string' && body.website.trim().length > 0) {
    return NextResponse.json({ ok: true });
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const phoneDigits =
    typeof body.phone === 'string' ? body.phone.replace(/\D/g, '').slice(-10) : '';
  const message = typeof body.message === 'string' ? body.message.trim() : '';

  if (name.length < 2 || name.length > 100) {
    return NextResponse.json(
      { error: 'Please enter your name (2–100 characters).' },
      { status: 400 }
    );
  }
  if (!/^[6-9]\d{9}$/.test(phoneDigits)) {
    return NextResponse.json(
      { error: 'Please enter a valid 10-digit Indian mobile number.' },
      { status: 400 }
    );
  }
  if (message.length < 8 || message.length > 1500) {
    return NextResponse.json(
      { error: 'Please write a message between 8 and 1500 characters.' },
      { status: 400 }
    );
  }

  const ip = extractClientIp(request);
  const rate = await enforceKeyedRateLimit({
    keys: [`contact:ip:${ip}`, `contact:phone:${phoneDigits}`],
    maxAttempts: 5,
    windowMs: 15 * 60 * 1000,
    errorMessage: 'Too many messages sent recently. Please try again in a few minutes or call/WhatsApp us directly.',
  });
  if (!rate.ok) {
    return NextResponse.json({ error: rate.error }, { status: 429 });
  }

  const createdAt = new Date().toISOString();
  const service = createServiceRoleClient();
  if (service) {
    const { error } = await service.from('contact_messages').insert({
      name,
      phone: phoneDigits,
      message,
      ip_address: ip,
      status: 'new',
      created_at: createdAt,
    });
    if (error) {
      console.error('[Contact form DB save error]', error.message);
      return NextResponse.json(
        { error: 'Unable to save your message right now. Please WhatsApp or call us directly.' },
        { status: 500 }
      );
    }
  }

  await sendContactMessageEmailToOwner({
    name,
    phone: phoneDigits,
    message,
    createdAt,
  }).catch(() => {});

  return NextResponse.json({ ok: true });
}
