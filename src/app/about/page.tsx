import type { Metadata } from 'next';
import { PolicyPageView } from '@/components/PolicyPageView';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'About Us',
  description: 'Learn about Chennai Gadgets — Your Trusted Gadget Store.',
};

export default function AboutPage() {
  return <PolicyPageView slug="about" title="About Chennai Gadgets" />;
}
