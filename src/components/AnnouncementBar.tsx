'use client';

import React, { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';

interface AnnouncementBarProps {
  announcements?: string[];
}

const DEFAULT_ANNOUNCEMENTS = [
  'Extra 25% OFF on Online Prepaid Orders (UPI, Cards, Netbanking)',
  'Need help? WhatsApp Enquiry 7305142434',
  'Fast Delivery across India · Cash on Delivery Available',
];

export function AnnouncementBar({ announcements }: AnnouncementBarProps) {
  const items =
    announcements && announcements.length > 0
      ? announcements
      : DEFAULT_ANNOUNCEMENTS;
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (items.length <= 1) return;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % items.length);
    }, 3500);
    return () => window.clearInterval(timer);
  }, [items.length]);

  return (
    <div className="bg-rg-primary text-white text-[11px] sm:text-xs font-semibold py-2 px-4">
      <div className="max-w-7xl mx-auto flex items-center justify-center gap-2 text-center">
        <Sparkles className="w-3.5 h-3.5 text-rg-footer-link shrink-0" />
        <p key={index} className="truncate">
          {items[index % items.length]}
        </p>
      </div>
    </div>
  );
}
