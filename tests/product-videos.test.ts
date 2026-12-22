import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetUser = vi.fn();

vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: () => ({
    auth: {
      getUser: mockGetUser,
    },
    storage: {
      listBuckets: vi.fn().mockResolvedValue({ data: [], error: null }),
      createBucket: vi.fn().mockResolvedValue({ data: null, error: null }),
      updateBucket: vi.fn().mockResolvedValue({ data: null, error: null }),
      from: () => ({
        createSignedUploadUrl: vi.fn(),
        getPublicUrl: () => ({ data: { publicUrl: 'https://example.com/v.mp4' } }),
        remove: vi.fn(),
      }),
    },
  }),
  createServiceRoleClient: () => null,
}));

import {
  DELETE as deleteVideoUpload,
  POST as requestVideoUpload,
} from '@/app/api/admin/video-upload/route';
import { POST as resolveVideoLink } from '@/app/api/admin/video-link/route';
import {
  hasValidVideoMagicBytes,
  validateProductVideosPayload,
} from '@/lib/validation/product';
import {
  MAX_TOTAL_VIDEOS,
  MAX_UPLOADED_VIDEOS,
  MAX_VIDEO_MB,
  MAX_VIDEO_SECONDS,
} from '@/lib/constants';
import {
  getVimeoEmbedUrl,
  getYouTubeEmbedUrl,
  getYouTubeThumbnailUrl,
  parseVideoLink,
  UNSUPPORTED_VIDEO_LINK_ERROR,
} from '@/lib/video/links';

function makeUploadedVideo(idx: number, overrides: Record<string, unknown> = {}) {
  return {
    id: `vid-${idx}`,
    provider: 'upload',
    storage_path: `drafts/vid-${idx}.mp4`,
    public_url: `https://example.supabase.co/storage/v1/object/public/product-videos/drafts/vid-${idx}.mp4`,
    poster_url: `https://example.supabase.co/storage/v1/object/public/product-images/posters/p-${idx}.jpg`,
    duration_seconds: 20,
    size_bytes: 12 * 1024 * 1024, // 12 MB
    mime_type: 'video/mp4',
    position: idx,
    ...overrides,
  };
}

function makeYouTubeVideo(idx: number, videoId = 'dQw4w9WgXcQ') {
  return {
    id: `yt-${idx}`,
    provider: 'youtube',
    external_id: videoId,
    external_url: null,
    storage_path: null,
    public_url: '',
    poster_url: getYouTubeThumbnailUrl(videoId),
    duration_seconds: null,
    size_bytes: null,
    mime_type: null,
    position: idx,
  };
}

describe('Product video shared constants & upload rules', () => {
  it('syncs the 20 MB / 30s / 2 uploads / 3 total limits and validates magic bytes', () => {
    expect(MAX_VIDEO_MB).toBe(20);
    expect(MAX_VIDEO_SECONDS).toBe(30);
    expect(MAX_UPLOADED_VIDEOS).toBe(2);
    expect(MAX_TOTAL_VIDEOS).toBe(3);

    const mp4Bytes = new Uint8Array([
      0x00, 0x00, 0x00, 0x18,
      0x66, 0x74, 0x79, 0x70, // ftyp
      0x69, 0x73, 0x6f, 0x6d, // isom
    ]);
    expect(hasValidVideoMagicBytes(mp4Bytes)).toBe(true);

    const webmBytes = new Uint8Array([
      0x1a, 0x45, 0xdf, 0xa3,
      0x9f, 0x42, 0x86, 0x81,
      0x01, 0x42, 0xf7, 0x81,
    ]);
    expect(hasValidVideoMagicBytes(webmBytes)).toBe(true);

    const pdfBytes = new TextEncoder().encode('%PDF-1.7\n1 0 obj\n');
    expect(hasValidVideoMagicBytes(pdfBytes)).toBe(false);
  });

  it('allows 12 MB / 20s MP4, blocks 25 MB, 40s, and 3rd upload, while preserving existing large legacy videos', () => {
    // 12 MB / 20s passes
    const validUpload = validateProductVideosPayload([makeUploadedVideo(0)]);
    expect(validUpload.ok).toBe(true);

    // 25 MB new upload blocked
    const oversized25Mb = validateProductVideosPayload([
      makeUploadedVideo(0, { size_bytes: 25 * 1024 * 1024 }),
    ]);
    expect(oversized25Mb.ok).toBe(false);

    // 40 second new upload blocked
    const tooLong40s = validateProductVideosPayload([
      makeUploadedVideo(0, { duration_seconds: 40 }),
    ]);
    expect(tooLong40s.ok).toBe(false);

    // Existing saved > 20 MB / > 30s video remains saveable when editing
    const legacyPreserved = validateProductVideosPayload(
      [
        makeUploadedVideo(0, {
          storage_path: 'legacy/old-large.mp4',
          size_bytes: 32 * 1024 * 1024,
          duration_seconds: 45,
        }),
      ],
      { existingUploadPaths: new Set(['legacy/old-large.mp4']) }
    );
    expect(legacyPreserved.ok).toBe(true);

    // 3rd uploaded file blocked (max 2 uploads)
    const threeUploads = validateProductVideosPayload([
      makeUploadedVideo(0),
      makeUploadedVideo(1),
      makeUploadedVideo(2),
    ]);
    expect(threeUploads.ok).toBe(false);

    // 2 uploads + 1 YouTube link = 3 total accepted!
    const twoUploadsPlusLink = validateProductVideosPayload([
      makeUploadedVideo(0),
      makeUploadedVideo(1),
      makeYouTubeVideo(2),
    ]);
    expect(twoUploadsPlusLink.ok).toBe(true);
    if (twoUploadsPlusLink.ok) {
      expect(twoUploadsPlusLink.data).toHaveLength(3);
    }

    // 4th video of any kind blocked
    const fourTotal = validateProductVideosPayload([
      makeUploadedVideo(0),
      makeUploadedVideo(1),
      makeYouTubeVideo(2, 'dQw4w9WgXcQ'),
      makeYouTubeVideo(3, '9bZkp7q19f0'),
    ]);
    expect(fourTotal.ok).toBe(false);
  });
});

describe('Strict video link allowlist parser & canonical embed builders', () => {
  it('accepts YouTube watch, youtu.be, Shorts, Vimeo, and direct https .mp4 links', () => {
    const ytWatch = parseVideoLink('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=5s');
    expect(ytWatch).toEqual({
      ok: true,
      provider: 'youtube',
      externalId: 'dQw4w9WgXcQ',
      posterUrl: 'https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
      label: 'YouTube',
    });

    const ytShort = parseVideoLink('https://youtu.be/dQw4w9WgXcQ');
    expect(ytShort.ok && ytShort.provider === 'youtube' && ytShort.externalId).toBe('dQw4w9WgXcQ');

    const ytShorts = parseVideoLink('https://youtube.com/shorts/9bZkp7q19f0');
    expect(ytShorts.ok && ytShorts.provider === 'youtube' && ytShorts.externalId).toBe('9bZkp7q19f0');

    expect(getYouTubeEmbedUrl('dQw4w9WgXcQ')).toBe(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1&playsinline=1'
    );

    const vimeo = parseVideoLink('https://vimeo.com/76979871');
    expect(vimeo).toEqual({
      ok: true,
      provider: 'vimeo',
      externalId: '76979871',
      label: 'Vimeo',
    });
    expect(getVimeoEmbedUrl('76979871')).toBe('https://player.vimeo.com/video/76979871');

    const mp4 = parseVideoLink('https://cdn.example.com/demos/watch.mp4');
    expect(mp4.ok && mp4.provider === 'file' && mp4.externalUrl).toBe(
      'https://cdn.example.com/demos/watch.mp4'
    );

    const cloudinary = parseVideoLink('https://res.cloudinary.com/demo/video/upload/watch_clip');
    expect(cloudinary.ok && cloudinary.provider === 'file').toBe(true);
  });

  it('rejects http, other websites, javascript: URLs, malformed YouTube IDs, and oversized URLs', () => {
    const cases = [
      'http://youtube.com/watch?v=dQw4w9WgXcQ',
      'http://cdn.example.com/demo.mp4',
      'https://dailymotion.com/video/x8abcd',
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ!!extra',
      'https://youtu.be/tooShort',
      `https://cdn.example.com/${'a'.repeat(500)}.mp4`,
    ];

    for (const bad of cases) {
      const res = parseVideoLink(bad);
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.error).toBe(UNSUPPORTED_VIDEO_LINK_ERROR);
      }
    }
  });
});

describe('Admin video API auth enforcement', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://demo.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'demo-anon-key-123456';
    process.env.OWNER_EMAIL = 'owner@chennaigadgets.com';
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('rejects unauthenticated requests to /api/admin/video-upload and /api/admin/video-link with 401', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

    const uploadPost = await requestVideoUpload(
      new Request('http://localhost/api/admin/video-upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: 'demo.mp4',
          contentType: 'video/mp4',
          sizeBytes: 1_000_000,
          durationSeconds: 10,
        }),
      })
    );
    expect(uploadPost.status).toBe(401);

    const uploadDelete = await deleteVideoUpload(
      new Request('http://localhost/api/admin/video-upload', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ storagePath: 'drafts/demo.mp4', posterUrl: '' }),
      })
    );
    expect(uploadDelete.status).toBe(401);

    const linkPost = await resolveVideoLink(
      new Request('http://localhost/api/admin/video-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: 'https://youtu.be/dQw4w9WgXcQ' }),
      })
    );
    expect(linkPost.status).toBe(401);
  });
});
