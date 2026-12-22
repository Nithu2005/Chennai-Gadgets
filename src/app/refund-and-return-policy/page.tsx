import type { Metadata } from 'next';
import { PolicyPageView } from '@/components/PolicyPageView';
import { SITE_CONFIG } from '@/lib/siteConfig';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Refund & Return Policy',
  description: `7-day return, replacement, and refund rules for ${SITE_CONFIG.name}, including unboxing video verification, online & COD refund timelines.`,
};

export default function RefundAndReturnPolicyPage() {
  return <PolicyPageView slug="returns" title="Refund & Return Policy" />;
}
