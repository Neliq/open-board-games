import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // The diagram hooks need a DOM; the server-render test works in jsdom too.
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
