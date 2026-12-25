import { defineConfig } from 'vitest/config';

// The unit tests are the domain's own: pure functions, no browser, no database.
// The Playwright specs under tests/acceptance are not Vitest's to collect.
export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
  },
});
