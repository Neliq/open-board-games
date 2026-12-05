import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
    execArgv: ['--disable-warning=THREE_CJS_DEPRECATED'],
  },
});
