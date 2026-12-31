import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './', // works from any folder, such as username.github.io/snow-rally/
  build: { target: 'esnext', chunkSizeWarningLimit: 1000 },
  test: { include: ['tests/unit/**/*.test.js'] },
});
