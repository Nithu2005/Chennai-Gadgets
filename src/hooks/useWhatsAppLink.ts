'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  buildWhatsAppUrl,
  buildWhatsAppWebUrl,
  isMobileUserAgent,
} from '@/lib/whatsapp';

/**
 * Computes the WhatsApp `<a href>` on the client when the page loads and
 * updates immediately whenever `messageOrBuilder` changes (e.g., quantity or cart).
 * Uses `whatsapp://send` on mobile (same-tab native link) and
 * `https://api.whatsapp.com/send` on desktop (or as fallback).
 */
export function useWhatsAppLink(
  messageOrBuilder: string | ((origin: string) => string)
) {
  const [isMobile, setIsMobile] = useState(false);
  const [origin, setOrigin] = useState('');

  useEffect(() => {
    setIsMobile(isMobileUserAgent());
    setOrigin(window.location.origin);
  }, []);

  const message = useMemo(
    () =>
      typeof messageOrBuilder === 'function'
        ? messageOrBuilder(origin)
        : messageOrBuilder,
    [messageOrBuilder, origin]
  );

  const href = useMemo(
    () => buildWhatsAppUrl(message, isMobile),
    [message, isMobile]
  );

  const webFallbackHref = useMemo(
    () => buildWhatsAppWebUrl(message),
    [message]
  );

  return {
    href,
    webFallbackHref,
    isMobile,
  };
}
