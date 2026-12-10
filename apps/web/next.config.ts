import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@khetrio/shared', '@khetrio/ui-tokens'],
};

export default nextConfig;

