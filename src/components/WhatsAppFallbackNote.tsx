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
      className={`text-slate-500 text-center leading-tight ${
        compact ? 'text-[10px]' : 'text-[11px] sm:text-xs'
      }`}
    >
      WhatsApp not opening?{' '}
      <a
        href={`tel:+${WHATSAPP_E164_NUMBER}`}
        className="font-semibold text-[#0D5BC6] underline"
      >
        Call
      </a>{' '}
      or{' '}
      <a
        href={webFallbackHref}
        target="_blank"
        rel="noopener noreferrer"
        className="font-semibold text-[#0D5BC6] underline"
      >
        WhatsApp {WHATSAPP_DISPLAY_NUMBER}
      </a>
    </p>
  );
}
