import { NextResponse } from 'next/server';
import { createPublicAnonClient } from '@/lib/supabase/server';

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const product_id = typeof body.product_id === 'string' ? body.product_id.trim() : '';
  const customer_name =
    typeof body.customer_name === 'string' ? body.customer_name.trim() : '';
  const comment = typeof body.comment === 'string' ? body.comment.trim() : '';
  const rating = typeof body.rating === 'number' ? Math.round(body.rating) : 0;
  const photo_url = typeof body.photo_url === 'string' ? body.photo_url.trim() : '';

  if (!product_id || customer_name.length < 2 || comment.length < 3) {
    return NextResponse.json(
      { error: 'Please fill in your name, rating, and review comment.' },
      { status: 400 }
    );
  }

  if (rating < 1 || rating > 5) {
    return NextResponse.json(
      { error: 'Rating must be between 1 and 5 stars.' },
      { status: 400 }
    );
  }

  const supabase = createPublicAnonClient();
  if (!supabase) {
    return NextResponse.json({ error: 'Store not configured.' }, { status: 503 });
  }

  const { error } = await supabase.from('reviews').insert({
    product_id,
    customer_name,
    rating,
    comment,
    photo_url,
    is_approved: false,
  });

  if (error) {
    return NextResponse.json(
      { error: 'Unable to submit review right now.' },
      { status: 400 }
    );
  }

  return NextResponse.json(
    { ok: true, message: 'Thank you! Your review will appear after owner approval.' },
    { status: 201 }
  );
}
