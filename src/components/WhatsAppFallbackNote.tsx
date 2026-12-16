import { WHATSAPP_DISPLAY_NUMBER, WHATSAPP_E164_NUMBER } from '@/lib/constants';

export function WhatsAppFallbackNote({
  webFallbackHref,
  compact = false,
}: {
  webFallbackHref: string;
  compact?: boolean;
}) {
  return (
    <p
      className={`text-rg-muted-on-white text-center leading-tight ${
        compact ? 'text-[10px]' : 'text-[11px] sm:text-xs'
      }`}
    >
      WhatsApp not opening?{' '}
      <a
        href={`tel:+${WHATSAPP_E164_NUMBER}`}
        className="font-semibold text-rg-accent underline"
      >
        Call
      </a>{' '}
      or{' '}
      <a
        href={webFallbackHref}
        target="_blank"
        rel="noopener noreferrer"
        className="font-semibold text-rg-accent underline"
      >
        WhatsApp {WHATSAPP_DISPLAY_NUMBER}
      </a>
    </p>
  );
}
