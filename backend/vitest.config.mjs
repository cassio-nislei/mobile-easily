import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.{js,mjs}'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      include: ['src/**/*.js'],
      exclude: ['src/server.js', 'src/database/migrate.js'],
    },
    globals: true,
    setupFiles: ['tests/setup.mjs'],
    testTimeout: 10000,
  },
});