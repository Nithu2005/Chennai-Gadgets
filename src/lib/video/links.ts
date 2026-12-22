/**
 * Shared strict allowlist parser and canonical URL builders for external video links.
 * Used identically by both the admin form (client) and Next.js API routes (server).
 */

export const MAX_VIDEO_LINK_LENGTH = 500;

export const UNSUPPORTED_VIDEO_LINK_ERROR =
  'Only YouTube, Vimeo or direct .mp4 / .webm links are supported.';

export const YOUTUBE_VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;
export const VIMEO_VIDEO_ID_REGEX = /^\d{4,15}$/;

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'www.youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

const VIMEO_HOSTS = new Set(['vimeo.com', 'www.vimeo.com']);

const ALLOWED_FILE_EXTENSIONS = ['.mp4', '.webm', '.mov'] as const;

export type ParsedVideoLink =
  | {
      ok: true;
      provider: 'youtube';
      externalId: string;
      posterUrl: string;
      label: 'YouTube';
    }
  | {
      ok: true;
      provider: 'vimeo';
      externalId: string;
      label: 'Vimeo';
    }
  | {
      ok: true;
      provider: 'file';
      externalUrl: string;
      mimeType: string;
      label: 'Link';
    }
  | { ok: false; error: string };

export function getYouTubeThumbnailUrl(id: string): string {
  const clean = (id || '').trim();
  if (!YOUTUBE_VIDEO_ID_REGEX.test(clean)) return '';
  return `https://img.youtube.com/vi/${clean}/hqdefault.jpg`;
}

export function getYouTubeEmbedUrl(id: string): string {
  const clean = (id || '').trim();
  if (!YOUTUBE_VIDEO_ID_REGEX.test(clean)) return '';
  return `https://www.youtube-nocookie.com/embed/${clean}?rel=0&modestbranding=1&playsinline=1`;
}

export function getVimeoEmbedUrl(id: string): string {
  const clean = (id || '').trim();
  if (!VIMEO_VIDEO_ID_REGEX.test(clean)) return '';
  return `https://player.vimeo.com/video/${clean}`;
}

export function getVideoFileMimeFromUrl(urlPath: string): string {
  const lower = urlPath.toLowerCase();
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.mov')) return 'video/quicktime';
  return 'video/mp4';
}

/**
 * Validates user-supplied video link against strict allowlist:
 * - YouTube: youtube.com/watch?v=ID, youtu.be/ID, youtube.com/shorts/ID, youtube.com/embed/ID
 *   (strictly extracts only the 11-char ID matching ^[A-Za-z0-9_-]{11}$)
 * - Vimeo: vimeo.com/<digits>
 * - Direct https video files ending in .mp4, .webm, or .mov, plus Cloudinary video/Supabase public video URLs
 */
export function parseVideoLink(rawInput: string): ParsedVideoLink {
  if (typeof rawInput !== 'string') {
    return { ok: false, error: UNSUPPORTED_VIDEO_LINK_ERROR };
  }

  const trimmed = rawInput.trim();
  if (
    !trimmed ||
    trimmed.length > MAX_VIDEO_LINK_LENGTH ||
    /[\s<>"'`\\]/.test(trimmed) ||
    /[\u0000-\u001F\u007F]/.test(trimmed)
  ) {
    return { ok: false, error: UNSUPPORTED_VIDEO_LINK_ERROR };
  }

  if (!trimmed.toLowerCase().startsWith('https://')) {
    return { ok: false, error: UNSUPPORTED_VIDEO_LINK_ERROR };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: UNSUPPORTED_VIDEO_LINK_ERROR };
  }

  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || !parsed.hostname) {
    return { ok: false, error: UNSUPPORTED_VIDEO_LINK_ERROR };
  }

  const host = parsed.hostname.toLowerCase();

  // 1. YouTube allowlist (extract strictly validated 11-character ID, never keep raw URL)
  if (YOUTUBE_HOSTS.has(host)) {
    let candidateId: string | null = null;
    if (host === 'youtu.be' || host === 'www.youtu.be') {
      const match = /^\/([A-Za-z0-9_-]{11})\/?$/.exec(parsed.pathname);
      if (match) candidateId = match[1];
    } else if (parsed.pathname === '/watch') {
      const vParam = parsed.searchParams.get('v') ?? '';
      if (YOUTUBE_VIDEO_ID_REGEX.test(vParam)) {
        candidateId = vParam;
      }
    } else {
      const pathMatch = /^\/(?:shorts|embed)\/([A-Za-z0-9_-]{11})\/?$/.exec(
        parsed.pathname
      );
      if (pathMatch) candidateId = pathMatch[1];
    }

    if (!candidateId || !YOUTUBE_VIDEO_ID_REGEX.test(candidateId)) {
      return { ok: false, error: UNSUPPORTED_VIDEO_LINK_ERROR };
    }

    return {
      ok: true,
      provider: 'youtube',
      externalId: candidateId,
      posterUrl: getYouTubeThumbnailUrl(candidateId),
      label: 'YouTube',
    };
  }

  // 2. Vimeo allowlist (strictly numeric id)
  if (VIMEO_HOSTS.has(host)) {
    const match = /^\/(\d{4,15})\/?$/.exec(parsed.pathname);
    if (!match || !VIMEO_VIDEO_ID_REGEX.test(match[1])) {
      return { ok: false, error: UNSUPPORTED_VIDEO_LINK_ERROR };
    }
    return {
      ok: true,
      provider: 'vimeo',
      externalId: match[1],
      label: 'Vimeo',
    };
  }

  // 3. Direct HTTPS video files (.mp4 / .webm / .mov) + Cloudinary video / Supabase storage URLs
  const lowerPath = parsed.pathname.toLowerCase();
  const hasAllowedExt = ALLOWED_FILE_EXTENSIONS.some((ext) => lowerPath.endsWith(ext));
  const isCloudinaryVideo =
    host === 'res.cloudinary.com' &&
    lowerPath.includes('/video/upload/') &&
    (hasAllowedExt || !/\.[a-z0-9]{2,5}$/i.test(lowerPath));
  const isSupabasePublicVideo =
    host.endsWith('.supabase.co') &&
    lowerPath.includes('/storage/v1/object/public/') &&
    hasAllowedExt;

  if (!hasAllowedExt && !isCloudinaryVideo && !isSupabasePublicVideo) {
    return { ok: false, error: UNSUPPORTED_VIDEO_LINK_ERROR };
  }

  parsed.hash = '';
  return {
    ok: true,
    provider: 'file',
    externalUrl: parsed.toString(),
    mimeType: getVideoFileMimeFromUrl(lowerPath),
    label: 'Link',
  };
}
