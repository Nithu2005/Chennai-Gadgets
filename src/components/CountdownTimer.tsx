'use client';

import React, { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';

export function CountdownTimer({ targetIso }: { targetIso: string }) {
  const [remaining, setRemaining] = useState<string>('');

  useEffect(() => {
    const update = () => {
      const diff = new Date(targetIso).getTime() - Date.now();
      if (!Number.isFinite(diff) || diff <= 0) {
        setRemaining('');
        return;
      }
      const hours = Math.floor(diff / 3600000);
      const mins = Math.floor((diff % 3600000) / 60000);
      const secs = Math.floor((diff % 60000) / 1000);
      setRemaining(
        `${String(hours).padStart(2, '0')}h : ${String(mins).padStart(2, '0')}m : ${String(secs).padStart(2, '0')}s`
      );
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [targetIso]);

  if (!remaining) return null;

  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-red-50 border border-red-100 px-2.5 py-1 text-[11px] font-bold text-red-600">
      <Clock className="w-3 h-3" />
      <span>Ends in {remaining}</span>
    </span>
  );
}
