// Measures how long one picture takes, with everything on, and how much each effect adds.
// A laptop speeds up and slows down while it is measured, so every effect is compared in alternating
// turns: on, off, on, off. It waits for the graphics chip after every picture.
// Run it with nothing else using the GPU.
// Usage: node tools/profile.mjs <url> <forest|lake|dark|hairpin|all, or metres> [effects, such as 1-4]
//   Without effects it only compares everything on with everything off.
import { openBrowser, openPage } from './lib-drive.mjs';

const [url, where = 'all', effects = '1-0'] = process.argv.slice(2);
const EVERYWHERE = { forest: 1420, lake: 1640, dark: 2060, hairpin: 1150 }; // metres along the road
const PLACES = where === 'all' ? EVERYWHERE : { [where]: EVERYWHERE[where] ?? Number(where) };
const all = [0, ...Array(12).fill(1)];
const NAMES = ['', 'noise', 'normals', 'roughness', 'shade', 'sky', 'shadows', 'mirror', 'glow', 'spray', 'beams', 'motion blur', 'film'];
const SETS = { 'everything off': Array(13).fill(0) };
const [firstEffect, lastEffect] = effects.split('-').map(Number);
for (let i = firstEffect; i <= lastEffect; i++) SETS[`${i} ${NAMES[i]}`] = all.map((v, k) => (k === i ? 0 : v));

const browser = await openBrowser();
// 1.3 million pixels, the most the game draws by default
const { page } = await openPage(browser, url, { view: { width: 1520, height: 855 } });
await page.evaluate(() => { window.PLAY.go(); window.PLAY.auto(1); window.__pump(20, 50); });
const table = {};
console.log(`started in ${(performance.now() / 1000).toFixed(0)} s`);
for (const [place, metres] of Object.entries(PLACES)) {
  table[place] = await page.evaluate(({ metres, SETS }) => {
    const P = window.PLAY;
    while (P.state().s < metres) P.tick();
    // our game: draw and wait for one pixel. The kit's game has its own timer that does the same.
    const gl = P.renderer?.getContext(), pixel = new Uint8Array(4);
    let code = 0; // the processor's share of the last picture
    const one = (on) => {
      if (!gl) return P.time(on, 1);
      P.set(on);
      P.tick(); P.tick();
      const t = performance.now();
      P.draw(1 / 60);
      code = performance.now() - t;
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      return performance.now() - t;
    };
    const median = (list) => list.sort((a, b) => a - b)[list.length >> 1];
    const all = [0, ...Array(12).fill(1)];
    for (let i = 0; i < 10; i++) one(all);
    const result = {}, full = [], codes = [];
    for (const [name, on] of Object.entries(SETS)) {
      one(on); // the first one may compile shaders
      const withIt = [], without = [];
      for (let turn = 0; turn < 3; turn++) {
        one(all);
        for (let i = 0; i < 2; i++) { withIt.push(one(all)); codes.push(code); }
        one(on);
        for (let i = 0; i < 2; i++) without.push(one(on));
      }
      full.push(...withIt);
      result[name] = name === 'everything off' ? median(without) : median(withIt) - median(without);
    }
    return { 'everything on': median(full), '  of which code': median(codes), ...result };
  }, { metres, SETS });
  console.log(`${place} done at ${(performance.now() / 1000).toFixed(0)} s`);
}
const rows = Object.keys(Object.values(table)[0]);
console.log('Milliseconds per picture. For the numbered effects: how much the effect adds.');
console.table(Object.fromEntries(rows.map((row) => [row, Object.fromEntries(Object.keys(PLACES).map((p) => [p, +table[p][row].toFixed(1)]))])));
const drawn = await page.evaluate(() => window.PLAY.renderer && { triangles: window.PLAY.renderer.info.render.triangles, calls: window.PLAY.renderer.info.render.calls });
if (drawn) console.log('last picture:', drawn);
await browser.close();
