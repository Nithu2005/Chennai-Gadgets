import { redirect } from 'next/navigation';
import { SITE_CONFIG } from '@/lib/siteConfig';

export default function RefundPolicyRedirectPage() {
  redirect(SITE_CONFIG.policyRoutes.returns);
}
