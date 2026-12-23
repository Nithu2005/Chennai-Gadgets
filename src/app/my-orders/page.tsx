import type { Metadata } from 'next';
import { MyOrdersClient } from '@/components/MyOrdersClient';
import { fetchStoreSettings } from '@/lib/store-data';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'My Orders',
  description:
    'View your Chennai Gadgets orders, ordered products, invoices, and live delivery status.',
};

export default async function MyOrdersPage() {
  const settings = await fetchStoreSettings();
  return <MyOrdersClient initialSettings={settings} />;
}
