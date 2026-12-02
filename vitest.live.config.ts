import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

// Tests that call the real Digitransit API. Needs DIGITRANSIT_KEY (node --env-file=.env.local).
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    include: ['tests/live/**/*.test.ts'],
    environment: 'node',
    testTimeout: 120_000,
    hookTimeout: 120_000,
    fileParallelism: false,
  },
});
