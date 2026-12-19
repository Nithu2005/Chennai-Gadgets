'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { DEFAULT_STORE_SETTINGS } from '@/lib/pricing';
import type { StoreSettings } from '@/types/store';

const StoreSettingsContext = createContext<StoreSettings>(DEFAULT_STORE_SETTINGS);

export function StoreSettingsProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);

  useEffect(() => {
    let active = true;
    fetch('/api/store-settings', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.settings) {
          setSettings(data.settings as StoreSettings);
        }
      })
      .catch(() => {
        // Keep default settings fallback
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <StoreSettingsContext.Provider value={settings}>
      {children}
    </StoreSettingsContext.Provider>
  );
}

export function useStoreSettings(): StoreSettings {
  return useContext(StoreSettingsContext);
}
