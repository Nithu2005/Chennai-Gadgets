import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Owner Portal',
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen bg-rg-blush text-rg-rosewood">{children}</div>;
}
