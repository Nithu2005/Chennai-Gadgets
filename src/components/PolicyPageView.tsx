import Link from 'next/link';
import { StoreHeader } from '@/components/StoreHeader';
import { TrustFooter } from '@/components/TrustFooter';
import { formatPhonePairs } from '@/lib/format';
import { getDefaultPolicyContent, type PolicySlug } from '@/lib/policies';
import { SITE_CONFIG } from '@/lib/siteConfig';
import { fetchStoreSettings } from '@/lib/store-data';

export async function PolicyPageView({
  slug,
  title,
}: {
  slug: PolicySlug;
  title: string;
}) {
  const settings = await fetchStoreSettings();
  const customText = settings.policies?.[slug]?.trim();
  const content = customText || getDefaultPolicyContent(slug, settings);

  const wa = settings.whatsapp_number || SITE_CONFIG.phoneDisplay;
  const addr = settings.shop_address || SITE_CONFIG.address;
  const email = settings.support_email || SITE_CONFIG.email;
  const mapsHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addr)}`;

  return (
    <div className="min-h-screen flex flex-col bg-rg-blush text-rg-rosewood">
      <StoreHeader announcements={settings.announcements} />

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
        <nav
          aria-label="Breadcrumb"
          className="text-xs sm:text-sm text-rg-muted-on-white flex items-center gap-2"
        >
          <Link href="/" className="font-semibold text-rg-accent hover:underline">
            Home
          </Link>
          <span>/</span>
          <span className="text-rg-rosewood font-medium">{title}</span>
        </nav>

        <article className="rounded-2xl border border-rg-border bg-white p-5 sm:p-8 space-y-5 shadow-xs">
          <div className="border-b border-rg-border pb-4 space-y-1.5">
            <h1 className="font-heading text-2xl sm:text-3xl font-bold text-rg-rosewood">
              {title}
            </h1>
            <p className="text-xs font-semibold text-rg-muted-on-white">
              Last updated: {SITE_CONFIG.policySettings.lastUpdatedDate}
            </p>
          </div>

          <div className="text-sm sm:text-base text-rg-rosewood/90 leading-relaxed whitespace-pre-line">
            {content}
          </div>

          <div className="pt-5 border-t border-rg-border bg-rg-blush/50 rounded-xl p-4 sm:p-5 space-y-1.5 text-xs sm:text-sm text-rg-rosewood">
            <p className="font-extrabold text-rg-rosewood">
              {SITE_CONFIG.name} — {SITE_CONFIG.tagline}
            </p>
            <p className="text-rg-muted-on-white">
              Proprietor: <span className="font-semibold text-rg-rosewood">{SITE_CONFIG.ownerName}</span> · Support Hours: {SITE_CONFIG.businessHours}
            </p>
            <p className="text-rg-muted-on-white">
              Address:{' '}
              <a
                href={mapsHref}
                target="_blank"
                rel="noopener noreferrer"
                className="text-rg-accent hover:underline font-medium"
              >
                {addr}
              </a>
            </p>
            <p className="text-rg-muted-on-white flex flex-wrap gap-x-4 gap-y-1">
              <span>
                Phone / WhatsApp:{' '}
                <a
                  href={`tel:+91${wa.replace(/\D/g, '').slice(-10)}`}
                  className="text-rg-accent hover:underline font-semibold tabular-nums"
                >
                  +91 {formatPhonePairs(wa)}
                </a>
              </span>
              <span>
                Email:{' '}
                <a
                  href={`mailto:${email}`}
                  className="text-rg-accent hover:underline font-semibold break-all"
                >
                  {email}
                </a>
              </span>
              <span>
                Instagram:{' '}
                <a
                  href={SITE_CONFIG.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-rg-accent hover:underline font-semibold"
                >
                  {SITE_CONFIG.instagramHandle}
                </a>
              </span>
            </p>
          </div>
        </article>
      </main>

      <TrustFooter settings={settings} />
    </div>
  );
}
