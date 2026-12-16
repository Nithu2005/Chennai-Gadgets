import type { Metadata } from 'next';
import { ContactPageClient } from '@/components/ContactPageClient';
import { SITE_CONFIG } from '@/lib/siteConfig';
import { fetchStoreSettings } from '@/lib/store-data';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Contact Us',
  description: `Contact ${SITE_CONFIG.name} at ${SITE_CONFIG.phoneDisplay}, ${SITE_CONFIG.email}, or visit us at ${SITE_CONFIG.address}.`,
};

export default async function ContactPage() {
  const settings = await fetchStoreSettings();
  return <ContactPageClient settings={settings} />;
}
