// Compares the drawing time of several builds. They are open at the same time and take turns every few
// pictures, so a laptop that speeds up or slows down treats them alike. The first one is the reference.
// A name that ends in Ghost first finishes the stage once, then drives a little behind its own ghost.
// Usage: node tools/compare.mjs <name>=<url>@<metres,metres,...> <name>=<url>@<metres,metres,...> ...
import { openBrowser, openPage } from './lib-drive.mjs';

const ROUNDS = 24, PICTURES = 6;
const builds = process.argv.slice(2).map((text) => {
  const [, name, url, places] = text.match(/^(\w+)=(.+)@([\d,]+)$/);
  return { name, url, places: places.split(',').map(Number) };
});
const median = (list) => { const l = [...list].sort((a, b) => a - b); return l[l.length >> 1]; };
const browser = await openBrowser();
for (const build of builds) {
  build.page = (await openPage(browser, build.url, { view: { width: 1520, height: 855 } })).page;
  await build.page.evaluate(() => { window.PLAY.go(); window.PLAY.auto(1); window.__pump(20, 50); });
  if (!build.name.endsWith('Ghost')) continue;
  await build.page.evaluate(() => { while (!window.PLAY.state().over) window.PLAY.tick(); window.__pump(3); });
  await build.page.keyboard.press('KeyR');
  await build.page.evaluate(() => { const P = window.PLAY; while (P.state().s < 64) P.tick(); P.backOnRoad(); });
}
const block = (pictures) => {
  const P = window.PLAY, gl = P.renderer.getContext(), pixel = new Uint8Array(4), times = [];
  P.set([0, ...Array(12).fill(1)]);
  P.tick(); // hardly moves the car, so every round sees the same place
  for (let i = 0; i < pictures; i++) {
    const t = performance.now();
    P.draw(1 / 60);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); // waits for the graphics chip
    times.push(performance.now() - t);
  }
  return times.slice(1); // the first one after a switch is not typical
};
for (let place = 0; place < builds[0].places.length; place++) {
  for (const build of builds) {
    await build.page.evaluate((metres) => { while (window.PLAY.state().s < metres) window.PLAY.tick(); }, build.places[place]);
    await build.page.evaluate(block, 12);
    build.rounds = [];
  }
  for (let round = 0; round < ROUNDS; round++) {
    const order = round % 2 ? [...builds].reverse() : builds;
    for (const build of order) build.rounds.push(median(await build.page.evaluate(block, PICTURES)));
  }
  console.log(builds.map((b) => {
    const ratios = b.rounds.map((t, i) => t / builds[0].rounds[i]).sort((x, y) => x - y);
    const percent = (at) => `${((ratios[Math.floor(at * (ratios.length - 1))] - 1) * 100).toFixed(0)}%`;
    return `${b.name} ${b.places[place]} m: ${median(b.rounds).toFixed(1)} ms` + (b === builds[0] ? '' : ` (${percent(0.5)}, middle half ${percent(0.25)} to ${percent(0.75)})`);
  }).join(' | '));
}
await browser.close();
