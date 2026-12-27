import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    // The hub's suite is one test, asked of every read of a format, of a whole text and of a range;
    // on a loaded machine it runs past the default of 5 seconds.
    testTimeout: 60_000,
  },
});
