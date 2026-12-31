// Shared by the tools: opens a page in a real-GPU browser with the clock under our control.
import { chromium } from '@playwright/test';

export const VIEW = { width: 1280, height: 720 };

export async function openBrowser() {
  return chromium.launch({
    channel: 'chromium',
    args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'],
  });
}

// Frames only advance when we call window.__pump(count, milliseconds each).
export async function openPage(browser, url, { manualClock = true, view = VIEW } = {}) {
  const page = await browser.newPage({ viewport: view, deviceScaleFactor: 1 });
  const problems = [];
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(`${m.type()}: ${m.text()}`));
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  if (manualClock) {
    await page.addInitScript(() => {
      let queue = [], now = 1000;
      window.requestAnimationFrame = (f) => queue.push(f);
      window.__pump = (count, ms = 1000 / 60) => {
        for (let i = 0; i < count; i++) {
          now += ms;
          const q = queue;
          queue = [];
          q.forEach((f) => f(now));
        }
      };
    });
  }
  await page.goto(url);
  // Timed polling: the default polls with requestAnimationFrame, which we have replaced.
  const ready = page.waitForFunction(() => window.PLAY, null, { timeout: 45000, polling: 200 });
  await ready.catch((e) => { throw new Error(`Game did not start. Console: ${JSON.stringify(problems)}`, { cause: e }); });
  return { page, problems };
}
