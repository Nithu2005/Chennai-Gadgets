import type { MetadataRoute } from 'next';
import { SITE_CONFIG } from '@/lib/siteConfig';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE_CONFIG.name,
    short_name: SITE_CONFIG.name,
    description: `${SITE_CONFIG.name} — ${SITE_CONFIG.tagline}`,
    start_url: '/',
    display: 'standalone',
    background_color: '#FFFFFF',
    theme_color: '#FDF3EE',
    icons: [
      {
        src: SITE_CONFIG.logo.icon192,
        sizes: '192x192',
        type: 'image/png',
      },
      {
        src: SITE_CONFIG.logo.icon512,
        sizes: '512x512',
        type: 'image/png',
      },
      {
        src: SITE_CONFIG.logo.appleTouchIcon,
        sizes: '180x180',
        type: 'image/png',
      },
    ],
  };
}
