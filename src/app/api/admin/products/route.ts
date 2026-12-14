import { NextResponse } from 'next/server';
import { requireOwnerSession } from '@/lib/auth/owner';
import { normalizeProductRow, validateProductPayload } from '@/lib/validation/product';

export async function GET() {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase
    .from('products')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json(
      { error: 'Failed to load products.' },
      { status: 500 }
    );
  }

  return NextResponse.json({
    products: (data ?? []).map((row) =>
      normalizeProductRow(row as Record<string, unknown>)
    ),
  });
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

  let { data, error } = await auth.supabase
    .from('products')
    .insert(parsed.data)
    .select('*')
    .single();

  if (error && /schema cache|column/i.test(error.message || '')) {
    const hasV2Data =
      parsed.data.mrp !== null ||
      Boolean(parsed.data.brand) ||
      parsed.data.extra_images.length > 0 ||
      Object.keys(parsed.data.specifications).length > 0;

    if (!hasV2Data) {
      const fallback = await auth.supabase
        .from('products')
        .insert({
          name: parsed.data.name,
          price: parsed.data.price,
          category: parsed.data.category,
          description: parsed.data.description,
          image_url: parsed.data.image_url,
          in_stock: parsed.data.in_stock,
        })
        .select('*')
        .single();
      data = fallback.data;
      error = fallback.error;
    } else {
      return NextResponse.json(
        {
          error:
            'Please run supabase/migration_v2.sql in Supabase SQL Editor to enable MRP, Brand, Extra Images, and Specifications.',
        },
        { status: 400 }
      );
    }
  }

  if (error) {
    return NextResponse.json(
      { error: error.message || 'Failed to create product.' },
      { status: 403 }
    );
  }

  return NextResponse.json(
    { product: normalizeProductRow(data as Record<string, unknown>) },
    { status: 201 }
  );
}
