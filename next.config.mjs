/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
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
