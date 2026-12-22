import type { Metadata } from 'next';
import { PolicyPageView } from '@/components/PolicyPageView';
import { SITE_CONFIG } from '@/lib/siteConfig';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: `Privacy Policy for ${SITE_CONFIG.name}: what data we collect, Razorpay card/UPI non-storage, courier sharing, DPDP rights, and WhatsApp/SMS opt-out.`,
};

export default function PrivacyPolicyPage() {
  return <PolicyPageView slug="privacy" title="Privacy Policy" />;
}
