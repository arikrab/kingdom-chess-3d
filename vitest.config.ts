import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Engine tests run in a DOM-less `node` environment to prove the engine has
    // zero browser dependencies. UI tests (later) opt into jsdom per-file.
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
