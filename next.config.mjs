/** @type {import('next').NextConfig} */
const cspDirectives = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://checkout.razorpay.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https://*.supabase.co https://img.youtube.com https://i.vimeocdn.com",
  "media-src 'self' blob: https://*.supabase.co https://res.cloudinary.com https:",
  "frame-src 'self' https://www.youtube-nocookie.com https://player.vimeo.com https://api.razorpay.com https://checkout.razorpay.com https://maps.google.com https://www.google.com",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.razorpay.com https://lumberjack.razorpay.com https://api.postalpincode.in",
  "object-src 'none'",
  "base-uri 'self'",
].join('; ');

const nextConfig = {
  experimental: {
    scrollRestoration: true,
  },
  images: {
    imageSizes: [48, 64, 96, 128, 192, 400, 500],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    // Allow images served from Supabase Storage public buckets, YouTube, and Vimeo thumbnails
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.supabase.co',
        pathname: '/storage/v1/object/public/**',
      },
      {
        protocol: 'https',
        hostname: 'img.youtube.com',
        pathname: '/vi/**',
      },
      {
        protocol: 'https',
        hostname: 'i.vimeocdn.com',
        pathname: '/**',
      },
    ],
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: cspDirectives,
          },
        ],
      },
    ];
  },
};

export default nextConfig;
