import { NextResponse } from 'next/server';
import { createServiceRoleClient } from '@/lib/supabase/server';

export async function POST(request: Request) {
  let body: {
    name?: unknown;
    phone?: unknown;
    email?: unknown;
    consent?: unknown;
    source?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const phone = typeof body.phone === 'string' ? body.phone.replace(/\D/g, '').slice(-10) : '';
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  const consent = Boolean(body.consent);
  const source = typeof body.source === 'string' ? body.source : 'newsletter';

  if (name.length < 2) {
    return NextResponse.json({ error: 'Please enter your name.' }, { status: 400 });
  }

  if (!/^[6-9][0-9]{9}$/.test(phone)) {
    return NextResponse.json(
      { error: 'Please enter a valid 10-digit Indian WhatsApp number.' },
      { status: 400 }
    );
  }

  if (!consent) {
    return NextResponse.json(
      { error: 'Please confirm your consent to receive offers on WhatsApp.' },
      { status: 400 }
    );
  }

  const service = createServiceRoleClient();
  if (!service) {
    return NextResponse.json(
      { error: 'Customer subscription service is not configured.' },
      { status: 503 }
    );
  }

  const nowIso = new Date().toISOString();
  const { error } = await service.from('customers').upsert(
    {
      name,
      phone,
      email,
      marketing_consent: true,
      consent_timestamp: nowIso,
      source,
    },
    { onConflict: 'phone' }
  );

  if (error) {
    return NextResponse.json(
      { error: 'Unable to save subscription right now.' },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    message: 'Subscribed! You will receive exclusive Chennai Gadgets offers on WhatsApp.',
  });
}
