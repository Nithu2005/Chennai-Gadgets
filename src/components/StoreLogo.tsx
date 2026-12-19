import Image from 'next/image';
import Link from 'next/link';
import { SITE_CONFIG } from '@/lib/siteConfig';

type LogoSize = 'header' | 'compact' | 'footer' | 'login';

/**
 * Official round badge logo for Chennai Gadgets with a subtle rose-gold ring
 * on a crisp white circular surface.
 */
export function StoreLogo({
  compact = false,
  size,
  priority = true,
  href = '/',
  showText = true,
}: {
  compact?: boolean;
  size?: LogoSize;
  priority?: boolean;
  href?: string | null;
  showText?: boolean;
}) {
  const resolvedSize: LogoSize = size ?? (compact ? 'compact' : 'header');

  const imageBoxClass =
    resolvedSize === 'footer'
      ? 'w-24 h-24 aspect-square'
      : resolvedSize === 'login'
        ? 'w-20 h-20 sm:w-24 sm:h-24 aspect-square'
        : resolvedSize === 'compact'
          ? 'w-11 h-11 aspect-square'
          : 'w-[52px] h-[52px] md:w-16 md:h-16 aspect-square';

  const imgSrc =
    resolvedSize === 'footer' || resolvedSize === 'login'
      ? SITE_CONFIG.logo.icon512
      : SITE_CONFIG.logo.icon192;

  const imgSizes =
    resolvedSize === 'footer' || resolvedSize === 'login'
      ? '192px'
      : resolvedSize === 'compact'
        ? '88px'
        : '(max-width: 767px) 104px, 128px';

  const content = (
    <>
      <div
        className={`relative ${imageBoxClass} rounded-full p-[2px] bg-gradient-to-br from-rg-shine-light via-rg-shine-deep to-rg-shine-light shadow-xs shrink-0`}
      >
        <div className="relative w-full h-full rounded-full overflow-hidden bg-white">
          <Image
            src={imgSrc}
            alt={`${SITE_CONFIG.name} logo`}
            fill
            priority={priority}
            quality={95}
            sizes={imgSizes}
            className="object-contain"
          />
        </div>
      </div>

      {showText && resolvedSize !== 'login' && (
        <div
          className={`flex-col leading-none min-w-0 ${
            resolvedSize === 'header' ? 'hidden min-[350px]:flex' : 'flex'
          }`}
        >
          <span
            className={
              resolvedSize === 'footer'
                ? 'font-heading text-lg sm:text-xl font-bold tracking-tight text-rg-rosewood leading-tight'
                : resolvedSize === 'compact'
                  ? 'font-heading text-base font-bold tracking-tight text-rg-rosewood leading-tight'
                  : 'font-heading text-[15px] min-[390px]:text-[17px] sm:text-[21px] font-bold tracking-tight text-rg-rosewood leading-tight whitespace-nowrap'
            }
          >
            {SITE_CONFIG.name}
          </span>
          {resolvedSize !== 'compact' && (
            <span
              className={
                resolvedSize === 'footer'
                  ? 'mt-0.5 text-[11px] italic font-medium text-rg-muted'
                  : 'mt-0.5 text-[9.5px] sm:text-[11px] italic font-medium text-rg-muted truncate'
              }
            >
              {SITE_CONFIG.tagline}
            </span>
          )}
        </div>
      )}

      {showText && resolvedSize === 'login' && (
        <div className="flex flex-col items-center text-center leading-none">
          <span className="font-heading text-xl font-bold tracking-tight text-rg-rosewood">
            {SITE_CONFIG.name}
          </span>
          <span className="mt-1 text-xs italic font-medium text-rg-muted">
            {SITE_CONFIG.tagline}
          </span>
        </div>
      )}
    </>
  );

  const wrapperClass =
    resolvedSize === 'login'
      ? 'inline-flex flex-col items-center gap-2 group focus:outline-none'
      : 'inline-flex items-center gap-2 sm:gap-2.5 group focus:outline-none min-w-0';

  if (!href) {
    return <div className={wrapperClass}>{content}</div>;
  }

  return (
    <Link
      href={href}
      className={wrapperClass}
      aria-label={`${SITE_CONFIG.name} - ${SITE_CONFIG.tagline}`}
    >
      {content}
    </Link>
  );
}

/**
 * WhatsApp circular icon used in CTA banners, product page, and floating action button.
 */
export function WhatsAppIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={className}
      fill="currentColor"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path d="M16.004 3.2C8.936 3.2 3.2 8.932 3.2 16c0 2.256.592 4.464 1.716 6.404L3.092 29.06l6.816-1.788A12.745 12.745 0 0 0 16.004 28.8C23.068 28.8 28.8 23.068 28.8 16S23.068 3.2 16.004 3.2Zm0 23.252a10.4 10.4 0 0 1-5.308-1.452l-.38-.224-4.044 1.06 1.08-3.944-.248-.396A10.422 10.422 0 0 1 5.552 16c0-5.764 4.688-10.452 10.452-10.452 5.76 0 10.448 4.688 10.448 10.452 0 5.764-4.688 10.452-10.448 10.452Zm5.732-7.828c-.312-.156-1.856-.916-2.144-1.02-.288-.104-.496-.156-.708.156-.208.312-.808 1.02-.992 1.228-.18.212-.364.236-.676.08-.312-.156-1.32-.488-2.516-1.552-.932-.832-1.56-1.856-1.744-2.168-.18-.312-.02-.48.136-.636.14-.14.312-.364.468-.548.156-.18.208-.312.312-.52.104-.208.052-.392-.028-.548-.076-.156-.708-1.704-.968-2.332-.256-.612-.516-.528-.708-.54h-.604c-.208 0-.548.08-.836.392-.288.312-1.096 1.072-1.096 2.612 0 1.544 1.124 3.036 1.28 3.244.156.208 2.212 3.38 5.36 4.74.748.324 1.332.516 1.788.66.752.24 1.436.204 1.976.124.604-.092 1.856-.76 2.116-1.492.26-.732.26-1.36.184-1.492-.08-.132-.288-.208-.6-.364Z" />
    </svg>
  );
}

/**
 * Clean Instagram outline icon used in footer, mobile menu drawer, and Contact Us page.
 */
export function InstagramIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
    </svg>
  );
}
