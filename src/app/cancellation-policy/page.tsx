import type { Metadata } from 'next';
import { PolicyPageView } from '@/components/PolicyPageView';
import { SITE_CONFIG } from '@/lib/siteConfig';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Cancellation Policy',
  description: `Order cancellation rules for prepaid and Cash on Delivery orders at ${SITE_CONFIG.name}.`,
};

export default function CancellationPolicyPage() {
  return <PolicyPageView slug="cancellation" title="Cancellation Policy" />;
}
