import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@obg/engine', '@obg/components', '@obg/lily-leap', '@obg/gem-guild', '@obg/tessera', '@obg/ui', '@obg/client', '@obg/renderer', '@obg/rules', '@obg/tutorial'],
};

export default nextConfig;
