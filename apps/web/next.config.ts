import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  transpilePackages: ['@khetrio/shared', '@khetrio/ui-tokens'],
};

export default nextConfig;

