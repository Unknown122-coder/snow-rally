// Drives the stage by itself and takes a picture at chosen places.
// Usage: node tools/tour.mjs <url> <output folder> <metres,metres,...>
import { mkdir, writeFile } from 'node:fs/promises';
import { openBrowser, openPage } from './lib-drive.mjs';

const [url, out, places] = process.argv.slice(2);
await mkdir(out, { recursive: true });
const browser = await openBrowser();
const { page, problems } = await openPage(browser, url, { view: { width: 960, height: 540 } });
console.log(`started in ${(performance.now() / 1000).toFixed(1)} s`);
await page.evaluate(() => { window.PLAY.go(); window.PLAY.auto(1); window.__pump(2); });
for (const metres of places.split(',').map(Number)) {
  const { data, ...state } = await page.evaluate((metres) => {
    const P = window.PLAY;
    while (P.state().s < metres) P.tick();
    window.__pump(2);
    return { ...P.state(), data: document.getElementById('stage').toDataURL('image/jpeg', 0.9) };
  }, metres);
  await writeFile(`${out}/${String(metres).padStart(4, '0')}.jpg`, Buffer.from(data.split(',')[1], 'base64'));
  console.log(metres, `${(state.v * 2.237).toFixed(0)} mph, ${state.d.toFixed(2)} m from the middle, ${(state.n / 120).toFixed(1)} s`);
}
console.log('problems:', problems.filter((p) => !/X4122|X3595/.test(p)).map((p) => p.slice(0, 1500)));
await browser.close();
