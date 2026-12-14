import { Headphones, ShieldCheck, Truck } from 'lucide-react';
import { STORE_NAME, STORE_TAGLINE } from '@/lib/constants';

/**
 * Full-width dark navy bottom trust bar matching the design template.
 */
export function TrustFooter() {
  return (
    <footer className="bg-[#082454] text-white mt-auto">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 sm:py-5">
        <div className="grid grid-cols-3 divide-x divide-white/25 items-center text-center">
          <div className="flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2.5 px-2">
            <ShieldCheck className="w-5 h-5 sm:w-6 sm:h-6 text-white shrink-0" />
            <span className="text-xs sm:text-sm font-semibold leading-tight">
              Trusted Store
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2.5 px-2">
            <Truck className="w-5 h-5 sm:w-6 sm:h-6 text-white shrink-0" />
            <span className="text-xs sm:text-sm font-semibold leading-tight">
              Fast Delivery
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2.5 px-2">
            <Headphones className="w-5 h-5 sm:w-6 sm:h-6 text-white shrink-0" />
            <span className="text-xs sm:text-sm font-semibold leading-tight">
              Customer Support
            </span>
          </div>
        </div>
      </div>

      <div className="border-t border-white/10 py-2.5 px-4 text-center text-[11px] text-white/70">
        © {new Date().getFullYear()} {STORE_NAME} · {STORE_TAGLINE}
      </div>
    </footer>
  );
}
