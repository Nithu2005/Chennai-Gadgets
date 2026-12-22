import type { Metadata } from 'next';
import { PolicyPageView } from '@/components/PolicyPageView';
import { SITE_CONFIG } from '@/lib/siteConfig';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Terms & Conditions',
  description: `Terms & Conditions for ${SITE_CONFIG.name}: eligibility, INR pricing, Razorpay online payments & COD, offers, liability, and Chennai, Tamil Nadu jurisdiction.`,
};

export default function TermsAndConditionsPage() {
  return <PolicyPageView slug="terms" title="Terms & Conditions" />;
}
