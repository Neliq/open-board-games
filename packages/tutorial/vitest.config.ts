import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // The coach bubble tests render DOM; the runner tests work in jsdom too.
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
