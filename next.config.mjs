/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    scrollRestoration: true,
  },
  images: {
    imageSizes: [48, 64, 96, 128, 192, 400, 500],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    // Allow images served from Supabase Storage public buckets and local /public assets
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.supabase.co',
        pathname: '/storage/v1/object/public/**',
      },
    ],
  },
};

export default nextConfig;
