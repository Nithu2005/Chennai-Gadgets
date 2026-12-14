import Link from 'next/link';
import { STORE_NAME, STORE_TAGLINE } from '@/lib/constants';

/**
 * Brand logo featuring the blue "C" shopping-bag emblem alongside
 * "Chennai Gadgets" and the "Your Trusted Gadget Store" tagline.
 */
export function StoreLogo({ compact = false }: { compact?: boolean }) {
  return (
    <Link
      href="/"
      className="inline-flex items-center gap-2.5 group focus:outline-none"
      aria-label={`${STORE_NAME} - ${STORE_TAGLINE}`}
    >
      {/* Blue Shopping Bag "C" Icon */}
      <svg
        viewBox="0 0 48 52"
        className={compact ? 'w-9 h-10 shrink-0' : 'w-11 h-12 shrink-0'}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        {/* Bag Handle */}
        <path
          d="M16 15V12C16 7.58172 19.5817 4 24 4C28.4183 4 32 7.58172 32 12V15"
          stroke="#0D5BC6"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        {/* Bag Body */}
        <path
          d="M7.5 16.5C7.8 14.5 9.5 13 11.5 13H36.5C38.5 13 40.2 14.5 40.5 16.5L43.2 42.5C43.6 46.1 40.8 49.2 37.2 49.2H10.8C7.2 49.2 4.4 46.1 4.8 42.5L7.5 16.5Z"
          fill="#0D5BC6"
          className="transition-colors group-hover:fill-[#0A4AA3]"
        />
        {/* Bold White "C" */}
        <path
          d="M30.2 25.4C28.9 23.8 27.1 22.9 24.8 22.9C20.5 22.9 17.5 26.2 17.5 31.1C17.5 36.1 20.5 39.3 24.8 39.3C27.2 39.3 29.1 38.3 30.4 36.6"
          stroke="#FFFFFF"
          strokeWidth="4.4"
          strokeLinecap="round"
        />
      </svg>

      <div className="flex flex-col leading-none">
        <span className="text-[19px] sm:text-[22px] font-extrabold tracking-tight text-[#0A2558] leading-[1.02]">
          Chennai
          <br />
          Gadgets
        </span>
        {!compact && (
          <span className="mt-0.5 text-[10px] sm:text-[11px] italic font-medium text-[#0A2558]/80">
            {STORE_TAGLINE}
          </span>
        )}
      </div>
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
