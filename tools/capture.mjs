// Takes the same set of pictures from the kit's game or from ours, so they can be compared.
// Usage: node tools/capture.mjs <url> <output folder> [part, such as 1/2]
import { mkdir, writeFile } from 'node:fs/promises';
import { openBrowser, openPage } from './lib-drive.mjs';

const [url, out, part = '1/1'] = process.argv.slice(2);
const [which, parts] = part.split('/').map(Number);
const all = Array(13).fill(1); all[0] = 0;
const upTo = (n) => all.map((_, i) => (i && i <= n ? 1 : 0));
// [name, seconds into the automatic drive, switches]
const SHOTS = [
  ['start-all', 1, all], ['flat', 3, upTo(0)], ['noise', 5, upTo(1)], ['normals', 7, upTo(2)],
  ['roughness', 9, upTo(3)], ['shade', 11, upTo(4)], ['sky', 13, upTo(5)], ['shadows', 16, upTo(6)],
  ['lake', 26, upTo(7)], ['lake-all', 27, all], ['spray', 31, upTo(9)], ['dark-all', 36, all], ['last-all', 42, all],
];
await mkdir(out, { recursive: true });
const browser = await openBrowser();
const { page, problems } = await openPage(browser, url);
const gpu = await page.evaluate(() => {
  const gl = document.createElement('canvas').getContext('webgl2'), e = gl.getExtension('WEBGL_debug_renderer_info');
  return gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
});
console.log('gpu:', gpu);
const states = {};
await page.evaluate(() => { window.PLAY.go(); window.PLAY.auto(1); });
await page.evaluate(() => window.__pump(20, 50)); // let the opening roll finish
let ticks = await page.evaluate(() => window.PLAY.state().n);
for (const [name, second, switches] of SHOTS.filter((_, i) => Math.floor((i * parts) / SHOTS.length) === which - 1)) {
  const result = await page.evaluate(({ target, switches }) => {
    const P = window.PLAY;
    while (P.state().n < target - 120) P.tick(); // drive without drawing
    P.set([...switches]);
    window.__pump(20, 50); // one second in big steps: the switch has rolled out
    window.__pump(3); // then normal frames, so the motion blur is the usual length
    return { ...P.state(), data: document.getElementById('stage').toDataURL('image/png') };
  }, { target: second * 120, switches });
  const { data, ...state } = result;
  states[name] = state;
  await writeFile(`${out}/${name}.png`, Buffer.from(data.split(',')[1], 'base64'));
  console.log(name.padEnd(12), 's', state.s.toFixed(2), 'v', state.v.toFixed(2));
}
await writeFile(`${out}/states-${which}.json`, JSON.stringify({ gpu, states, problems }, null, 1));
console.log('problems:', problems.length ? problems : 'none');
await browser.close();
