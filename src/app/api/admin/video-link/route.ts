import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import { requireOwnerSession } from '@/lib/auth/owner';
import { PRODUCT_IMAGE_BUCKET } from '@/lib/constants';
import { createServiceRoleClient } from '@/lib/supabase/server';
import { parseVideoLink } from '@/lib/video/links';
import type { ProductVideo } from '@/types/product';

async function cacheVimeoThumbnail(
  vimeoId: string,
  oembedThumbUrl: string
): Promise<string> {
  if (!oembedThumbUrl || !oembedThumbUrl.startsWith('https://')) {
    return '';
  }

  const service = createServiceRoleClient();
  if (!service) return oembedThumbUrl;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const imgRes = await fetch(oembedThumbUrl, { signal: controller.signal });
    clearTimeout(timer);

    if (!imgRes.ok) return oembedThumbUrl;
    const contentType = (imgRes.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
    if (!contentType.startsWith('image/')) return oembedThumbUrl;

    const bytes = new Uint8Array(await imgRes.arrayBuffer());
    if (bytes.byteLength === 0 || bytes.byteLength > 2 * 1024 * 1024) {
      return oembedThumbUrl;
    }

    const ext = contentType === 'image/png' ? 'png' : contentType === 'image/webp' ? 'webp' : 'jpg';
    const path = `posters/vimeo-${vimeoId}-${randomUUID()}.${ext}`;
    const { error } = await service.storage
      .from(PRODUCT_IMAGE_BUCKET)
      .upload(path, bytes, { contentType, upsert: false });

    if (error) return oembedThumbUrl;

    const {
      data: { publicUrl },
    } = service.storage.from(PRODUCT_IMAGE_BUCKET).getPublicUrl(path);

    return publicUrl || oembedThumbUrl;
  } catch {
    return oembedThumbUrl;
  }
}

/**
 * POST /api/admin/video-link
 * Validates a YouTube, Vimeo, or direct https .mp4/.webm/.mov URL against the strict allowlist
 * and (for Vimeo) fetches & caches the video thumbnail on the server.
 */
export async function POST(request: Request) {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  let body: { url?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 });
  }

  const parsed = parseVideoLink(typeof body.url === 'string' ? body.url : '');
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  if (parsed.provider === 'youtube') {
    const video: ProductVideo = {
      id: `yt-${parsed.externalId}-${Date.now()}`,
      provider: 'youtube',
      external_id: parsed.externalId,
      external_url: null,
      storage_path: null,
      public_url: '',
      poster_url: parsed.posterUrl,
      duration_seconds: null,
      size_bytes: null,
      mime_type: null,
      position: 0,
    };
    return NextResponse.json({ video });
  }

  if (parsed.provider === 'vimeo') {
    let posterUrl = '';
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const oembedUrl = `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(
        `https://vimeo.com/${parsed.externalId}`
      )}`;
      const res = await fetch(oembedUrl, { signal: controller.signal });
      clearTimeout(timer);
      if (res.ok) {
        const meta = (await res.json()) as {
          thumbnail_url?: string;
        };
        if (meta?.thumbnail_url) {
          posterUrl = await cacheVimeoThumbnail(
            parsed.externalId,
            meta.thumbnail_url
          );
        }
      }
    } catch {
      // Optional thumbnail fallback when offline/rate-limited
    }

    const video: ProductVideo = {
      id: `vm-${parsed.externalId}-${Date.now()}`,
      provider: 'vimeo',
      external_id: parsed.externalId,
      external_url: null,
      storage_path: null,
      public_url: '',
      poster_url: posterUrl,
      duration_seconds: null,
      size_bytes: null,
      mime_type: null,
      position: 0,
    };
    return NextResponse.json({ video });
  }

  const video: ProductVideo = {
    id: `link-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    provider: 'file',
    external_id: null,
    external_url: parsed.externalUrl,
    storage_path: null,
    public_url: parsed.externalUrl,
    poster_url: '',
    duration_seconds: null,
    size_bytes: null,
    mime_type: parsed.mimeType,
    position: 0,
  };
  return NextResponse.json({ video });
}
