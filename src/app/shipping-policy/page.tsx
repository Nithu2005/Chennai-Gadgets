import type { Metadata } from 'next';
import { PolicyPageView } from '@/components/PolicyPageView';
import { SITE_CONFIG } from '@/lib/siteConfig';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Shipping Policy',
  description: `Shipping charges, free shipping threshold, dispatch & delivery timelines, courier partners, and tracking on ${SITE_CONFIG.name}.`,
};

export default function ShippingPolicyPage() {
  return <PolicyPageView slug="shipping" title="Shipping Policy" />;
}
