import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/browser',
  timeout: 60000,
  workers: 1, // the graphics chip is shared, so one game at a time
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:5180/',
    viewport: { width: 1280, height: 720 },
    channel: 'chromium',
    launchOptions: { args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] },
  },
  webServer: { command: 'npm run build && npx vite preview --port 5180 --strictPort', url: 'http://localhost:5180/', reuseExistingServer: false },
});
