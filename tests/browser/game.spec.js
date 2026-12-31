import { expect, test } from '@playwright/test';

// Direct3D remarks about rounding and texture reads in loops; the kit's own game prints the same two.
const HARMLESS = /X4122|X3595/;
let problems;

test.beforeEach(async ({ page }) => {
  problems = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !HARMLESS.test(m.text())) problems.push(m.text()); });
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('response', (r) => { if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`); });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Drive', exact: true })).toBeVisible({ timeout: 45000 });
});
test.afterEach(() => expect(problems).toEqual([]));

test('drives for ten seconds with the keyboard', async ({ page }) => {
  await page.getByRole('button', { name: 'Drive', exact: true }).click();
  const before = await page.evaluate(() => window.PLAY.state().s);
  await page.keyboard.down('ArrowUp');
  await page.waitForTimeout(8500);
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(400);
  await page.keyboard.up('ArrowLeft');
  await page.waitForTimeout(1100);
  const after = await page.evaluate(() => window.PLAY.state());
  expect(after.s - before).toBeGreaterThan(150);
  expect(Number(await page.locator('#speed').textContent())).toBeGreaterThan(60);
  await page.screenshot({ path: 'test-results/driving.png' });
});

test('finishing shows the result, and R starts again', async ({ page }) => {
  await page.getByRole('button', { name: 'Drive', exact: true }).click();
  await page.evaluate(() => { window.PLAY.auto(1); while (!window.PLAY.state().over) window.PLAY.tick(); });
  await expect(page.locator('#result-text')).toHaveText(/^P[1-4] +\d:\d\d\.\d\d$/);
  await page.keyboard.press('KeyR');
  await expect(page.locator('#result')).toBeHidden();
  expect(await page.evaluate(() => window.PLAY.state().s)).toBeLessThan(200);
});

test('the ground has no holes', async ({ page }) => {
  expect(await page.evaluate(() => window.PLAY.holes())).toEqual([]);
});

test('each of the twelve effects changes the picture, and back', async ({ page }) => {
  const same = await page.evaluate(() => {
    const P = window.PLAY, canvas = document.getElementById('stage');
    window.requestAnimationFrame = () => 0; // stop the game's own drawing
    return new Promise((done) => setTimeout(() => {
      P.go(); P.auto(1);
      while (P.state().s < 1640) P.tick(); // the mirror and the forest are both in the picture
      const all = [0, ...Array(12).fill(1)];
      const shot = (on) => { P.set(on); P.draw(1 / 60); P.draw(1 / 60); return canvas.toDataURL(); };
      const full = shot(all), result = [];
      for (let i = 1; i <= 12; i++) if (shot(all.map((v, k) => (k === i ? 0 : v))) === full) result.push(i);
      done({ unchanged: result, comesBack: shot(all) === full });
    }, 200));
  });
  expect(same).toEqual({ unchanged: [], comesBack: true });
});
