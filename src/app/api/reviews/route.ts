import { NextResponse } from 'next/server';
import { enforceKeyedRateLimit, extractClientIp } from '@/lib/orders/server';
import { revalidateStorefrontPages } from '@/lib/revalidate-store';
import {
  recomputeProductRating,
  serializeReviewPhotoUrls,
} from '@/lib/reviews/photos';
import {
  createPublicAnonClient,
  createServiceRoleClient,
} from '@/lib/supabase/server';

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
  const serializedPhotos = serializeReviewPhotoUrls(
    Array.isArray(body.photo_urls) ? body.photo_urls : body.photo_url
  );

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

  const ip = extractClientIp(request);
  const rateCheck = await enforceKeyedRateLimit({
    keys: [ip && ip !== 'unknown' ? `review:ip:${ip}` : 'review:global'],
    maxAttempts: 10,
    windowMs: 15 * 60 * 1000,
    errorMessage: 'Too many review submissions. Please wait a few minutes.',
  });
  if (!rateCheck.ok) {
    return NextResponse.json({ error: rateCheck.error }, { status: 429 });
  }

  const service = createServiceRoleClient();
  if (service) {
    const { data: inserted, error } = await service
      .from('reviews')
      .insert({
        product_id,
        customer_name,
        rating,
        comment,
        photo_url: serializedPhotos,
        is_approved: true,
      })
      .select('*')
      .single();

    if (error || !inserted) {
      return NextResponse.json(
        { error: error?.message || 'Unable to submit review right now.' },
        { status: 400 }
      );
    }

    await recomputeProductRating(service, product_id);
    revalidateStorefrontPages([product_id]);

    return NextResponse.json(
      {
        ok: true,
        review: inserted,
        message: 'Thank you! Your review has been published.',
      },
      { status: 201 }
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
    photo_url: serializedPhotos,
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
