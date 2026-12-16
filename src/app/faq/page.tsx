import type { Metadata } from 'next';
import { PolicyPageView } from '@/components/PolicyPageView';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'FAQ',
  description: 'Frequently asked questions about Chennai Gadgets.',
};

export default function FaqPage() {
  return <PolicyPageView slug="faq" title="Frequently Asked Questions" />;
}
