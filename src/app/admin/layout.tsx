import type { Metadata } from 'next';
import { AdminLiveAlertsProvider } from '@/components/AdminLiveAlertsProvider';

export const metadata: Metadata = {
  title: 'Chennai Gadgets Admin',
  manifest: '/admin-manifest.json',
  appleWebApp: {
    capable: true,
    title: 'Chennai Gadgets Admin',
    statusBarStyle: 'default',
  },
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-rg-blush text-rg-rosewood">
      <AdminLiveAlertsProvider>{children}</AdminLiveAlertsProvider>
    </div>
  );
}
