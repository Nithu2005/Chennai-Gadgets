import type { Metadata } from 'next';
import { CheckoutClient } from '@/components/CheckoutClient';
import { fetchStoreSettings } from '@/lib/store-data';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Checkout — Extra 25% OFF on Prepaid Orders',
  description: 'Complete your Chennai Gadgets order via Razorpay UPI/Cards or WhatsApp.',
};

export default async function CheckoutPage() {
  const settings = await fetchStoreSettings();
  return <CheckoutClient settings={settings} />;
}
