import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PolicyPageView } from '@/components/PolicyPageView';
import { POLICY_PAGES, type PolicySlug } from '@/lib/policies';

export const dynamic = 'force-dynamic';

const VALID_POLICY_SLUGS = new Set<PolicySlug>([
  'shipping',
  'returns',
  'cancellation',
  'privacy',
  'terms',
]);

export async function generateMetadata({
  params,
}: {
  params: { slug: string };
}): Promise<Metadata> {
  const meta = POLICY_PAGES.find((p) => p.slug === params.slug);
  if (!meta) return { title: 'Page Not Found' };
  return {
    title: meta.title,
    description: meta.description,
  };
}

export default function PolicySlugPage({
  params,
}: {
  params: { slug: string };
}) {
  if (!VALID_POLICY_SLUGS.has(params.slug as PolicySlug)) {
    notFound();
  }
  const meta = POLICY_PAGES.find((p) => p.slug === params.slug)!;
  return <PolicyPageView slug={meta.slug} title={meta.title} />;
}
