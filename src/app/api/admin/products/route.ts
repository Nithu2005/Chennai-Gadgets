import { NextResponse } from 'next/server';
import { requireOwnerSession } from '@/lib/auth/owner';
import { validateProductPayload } from '@/lib/validation/product';

export async function GET() {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase
    .from('products')
    .select('id, name, price, category, description, image_url, in_stock, created_at')
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json(
      { error: 'Failed to load products.' },
      { status: 500 }
    );
  }

  return NextResponse.json({ products: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = validateProductPayload(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const { data, error } = await auth.supabase
    .from('products')
    .insert(parsed.data)
    .select('id, name, price, category, description, image_url, in_stock, created_at')
    .single();

  if (error) {
    return NextResponse.json(
      { error: error.message || 'Failed to create product.' },
      { status: 403 }
    );
  }

  return NextResponse.json({ product: data }, { status: 201 });
}
