import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: { '@obg/ui': fileURLToPath(new URL('../../packages/ui/src', import.meta.url)) },
  },
  test: {
    environment: 'jsdom',
    include: ['lib/**/*.test.{ts,tsx}', 'components/**/*.test.{ts,tsx}'],
  },
});
