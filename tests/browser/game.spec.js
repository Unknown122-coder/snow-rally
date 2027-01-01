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

const drive = (page) => page.getByRole('button', { name: 'Drive', exact: true }).click();
// the automatic driver, as fast as the computer can; optionally loses time by going back on the road once
const autoRun = (page, loseTime = false) => page.evaluate((loseTime) => {
  const P = window.PLAY;
  P.auto(1);
  while (P.state().s < 200) P.tick();
  if (loseTime) P.backOnRoad();
  while (!P.state().over) P.tick();
}, loseTime);

test('counts down, then drives for ten seconds with the keyboard', async ({ page }) => {
  await drive(page);
  await expect(page.locator('#count')).toHaveText('3');
  const before = await page.evaluate(() => window.PLAY.state().s);
  await page.keyboard.down('ArrowUp');
  await page.waitForTimeout(1000);
  expect(await page.evaluate(() => window.PLAY.state().s)).toBe(before); // held on the line
  await page.waitForTimeout(8000);
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(300);
  await page.keyboard.up('ArrowLeft');
  await page.waitForTimeout(700);
  const after = await page.evaluate(() => window.PLAY.state());
  expect(after.s - before).toBeGreaterThan(150);
  expect(after.clock).toBeGreaterThan(5);
  await page.screenshot({ path: 'test-results/driving.png' });
});

test('finish, race your ghost, beat it, and find it again after a reload', async ({ page }) => {
  await drive(page);
  expect(await page.evaluate(() => window.PLAY.state().ghost)).toBeCloseTo(60, 0); // the pace car
  await expect(page.locator('#lead')).toContainText('Pace car');
  await autoRun(page, true);
  await expect(page.locator('#result-note')).toContainText('The pace car took');
  await expect(page.locator('#result-time')).toHaveText(/^\d:\d\d\.\d\d$/);
  await expect(page.locator('#result-splits tr')).toHaveCount(4);
  const slow = await page.evaluate(() => window.PLAY.state().clock);

  await page.keyboard.press('KeyR');
  await expect(page.locator('#result')).toBeHidden();
  const again = await page.evaluate(() => window.PLAY.state());
  expect(again.s).toBeLessThan(61);
  expect(again.ghost).toBeCloseTo(60, 0);
  await autoRun(page);
  await expect(page.locator('#result-note')).toContainText('New best');
  const fast = await page.evaluate(() => window.PLAY.state().clock);
  expect(fast).toBeLessThan(slow - 1);

  await page.reload();
  await expect(page.locator('#best')).toContainText('Your best: 1:', { timeout: 45000 });
  expect(await page.evaluate(() => window.PLAY.state().best)).toBe(fast);
  await drive(page);
  expect(await page.evaluate(() => window.PLAY.state().ghost)).toBeCloseTo(60, 0);
});

test('the ghost can be seen, in the light and in the dark', async ({ page }) => {
  await drive(page);
  await autoRun(page);
  await expect(page.locator('#result')).toBeVisible();
  await page.keyboard.press('KeyR');
  const seen = await page.evaluate(() => {
    const P = window.PLAY, canvas = document.getElementById('stage'), small = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    window.requestAnimationFrame = () => 0;
    return new Promise((done) => setTimeout(() => {
      P.auto(1);
      while (P.state().s < 64) P.tick();
      P.backOnRoad(); // a little behind the ghost
      const [w, h] = [small.canvas.width, small.canvas.height] = [canvas.width, canvas.height];
      const picture = () => { P.draw(1 / 60); P.draw(1 / 60); small.drawImage(canvas, 0, 0); return small.getImageData(0, 0, w, h).data; };
      done([330, 1700, 2060].map((metres) => {
        while (P.state().s < metres) P.tick();
        const on = picture();
        P.hideGhost(true);
        const off = picture();
        P.hideGhost(false);
        let changed = 0;
        for (let i = 0; i < on.length; i += 4) if (Math.abs(on[i] - off[i]) + Math.abs(on[i + 1] - off[i + 1]) + Math.abs(on[i + 2] - off[i + 2]) > 45) changed++;
        return { metres, ahead: P.state().ghost - P.state().s, changed };
      }));
    }, 200));
  });
  console.log(JSON.stringify(seen));
  for (const place of seen) expect(place.changed, `pixels at ${place.metres} m`).toBeGreaterThan(300);
});

test('the steering help is remembered', async ({ page }) => {
  await expect(page.getByLabel('Light')).toBeChecked();
  await page.locator('#help label', { hasText: 'Off' }).click();
  await page.reload();
  await expect(page.getByLabel('Off')).toBeChecked({ timeout: 45000 });
  await drive(page);
  await page.keyboard.press('KeyH');
  await expect(page.locator('#message')).toHaveText('Steering help: full');
  expect(await page.evaluate(() => window.PLAY.state().help)).toBe('full');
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
