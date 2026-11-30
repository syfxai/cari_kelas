/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverActions: {
      bodySizeLimit: '2mb',
    },
    outputFileTracingIncludes: {
      '/api/owner/borang-template': ['./src/assets/private/**/*'],
    },
  },
};

export default nextConfig;
