import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['scripts/**/*.check.ts'],
    testTimeout: 180_000,
  },
});
