import { redirect } from 'next/navigation';
import { SITE_CONFIG } from '@/lib/siteConfig';

export default function ReturnPolicyRedirectPage() {
  redirect(SITE_CONFIG.policyRoutes.returns);
}
