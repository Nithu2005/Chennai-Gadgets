import Link from 'next/link';
import { StoreHeader } from '@/components/StoreHeader';
import { TrustFooter } from '@/components/TrustFooter';
import { getDefaultPolicyContent, type PolicySlug } from '@/lib/policies';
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

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <StoreHeader announcements={settings.announcements} />

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
        <nav className="text-xs sm:text-sm text-slate-500 flex items-center gap-2">
          <Link href="/" className="font-semibold text-[#0D5BC6] hover:underline">
            Home
          </Link>
          <span>/</span>
          <span className="text-[#0A2558] font-medium">{title}</span>
        </nav>

        <article className="rounded-2xl border border-slate-100 bg-[#F9FBFF] p-6 sm:p-8 space-y-4">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0A2558]">
            {title}
          </h1>
          <div className="text-sm sm:text-base text-[#0A2558]/90 leading-relaxed whitespace-pre-line">
            {content}
          </div>
        </article>
      </main>

      <TrustFooter settings={settings} />
    </div>
  );
}
