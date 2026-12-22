/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // Prevent static pre-render of API routes that use cookies/auth
    serverComponentsExternalPackages: [],
  },
  output: undefined,
  async redirects() {
    return [
      // /auth/signup was used in early marketing; redirect to the real route
      {
        source: '/auth/signup',
        destination: '/auth/register',
        permanent: true,
      },
    ];
  },
  images: {
    domains: ['avatars.githubusercontent.com', 'lh3.googleusercontent.com'],
  },
  async headers() {
    return [
      {
        source: '/api/webhooks/:path*',
        headers: [
          { key: 'Access-Control-Allow-Origin', value: '*' },
          { key: 'Access-Control-Allow-Methods', value: 'POST, OPTIONS' },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
