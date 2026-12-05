import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@obg/engine', '@obg/components', '@obg/lily-leap', '@obg/ui'],
};

export default nextConfig;
