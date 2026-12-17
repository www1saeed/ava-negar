import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['projects/extension/**/*.spec.{ts,mjs}'],
  },
});
