// Starts the game and runs it: steps the race, then draws it.
import './style.css';
import { STEPS_PER_SECOND } from './core/physics.js';
import { Race } from './core/race.js';
import { createStage } from './core/stage.js';
import testStage from '../stages/test.js';
import { createView } from './render/view.js';
import { chaseCamera } from './game/camera.js';
import { listenToKeys } from './game/input.js';
import { createSound } from './game/audio.js';
import { createHud } from './ui/hud.js';
import { createEffectsPanel } from './ui/effects-panel.js';

const $ = (selector) => document.querySelector(selector);
const canvas = $('#stage');
const STEP = 1 / STEPS_PER_SECOND;

const stage = createStage(testStage);
const race = new Race(stage);
const effects = [0, ...Array(12).fill(1)];
let pixels = Number(new URLSearchParams(location.search).get('mp')) || 1.3; // millions of pixels to draw at most
let started = false, sound = null, view = null;

function fitWindow() {
  const wanted = innerWidth * innerHeight * devicePixelRatio ** 2;
  const scale = Math.min(1, Math.sqrt((pixels * 1e6) / wanted)) * devicePixelRatio;
  view.setSize(Math.max(2, Math.round(innerWidth * scale)), Math.max(2, Math.round(innerHeight * scale)));
}

const hud = createHud();
const panel = createEffectsPanel(effects);

function restart() {
  race.reset();
  hud.hideResult();
}

function start() {
  if (started || !view) return;
  started = true;
  race.autopilot = false;
  restart();
  document.body.classList.add('driving');
  try { sound = createSound(); } catch { /* the game also works without sound */ }
}

listenToKeys(race.controls, (e) => {
  panel.handleKey(e);
  if (!started) { if (e.code === 'Enter' || e.code === 'Space' || e.code.startsWith('Arrow')) start(); return; }
  if (e.code === 'KeyR') race.finished ? restart() : race.backOnRoad();
  if (e.code === 'KeyM') sound?.toggleMute();
});
$('#go').onclick = start;
$('#again').onclick = (e) => { restart(); e.currentTarget.blur(); };

const shotAt = (time) => chaseCamera(stage, race.poseAt, time);
const drawFrame = (dt) => view.draw({ poseAt: race.poseAt, shotAt, time: race.time, dt: Math.max(dt, STEP), landings: race.landings, effects });

// On a slow machine the picture gets smaller, once, while the title is showing.
let frames = 0, slowTime = 0;
function watchSpeed(dt) {
  if (started || ++frames <= 30 || frames > 90) return;
  slowTime += dt;
  if (frames < 90) return;
  const average = slowTime / 60;
  if (average > 0.027) { pixels = average > 0.055 ? 0.35 : 0.65; fitWindow(); }
}

let last = 0, owed = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
  last = now;
  owed += dt;
  while (owed > STEP) {
    race.tick();
    owed -= STEP;
  }
  if (!started && race.finished) race.reset(); // the demo behind the title starts over
  drawFrame(dt);
  if (started) {
    hud.update(race);
    sound?.update(race.player);
    if (race.finished && $('#result').hidden) hud.showResult(race);
  }
  watchSpeed(dt);
}

try {
  view = await createView(canvas, stage, (message) => { $('#loading').textContent = message; });
  fitWindow();
  addEventListener('resize', fitWindow);
  race.autopilot = true;
  document.body.classList.add('ready');
  requestAnimationFrame(frame);
} catch (error) {
  $('#loading').textContent = 'The game could not start. It needs a browser with WebGL 2 and a graphics chip.';
  throw error;
}

// For the tools and the browser tests (tools/profile.mjs, tests/browser).
window.PLAY = {
  go: start,
  auto(on) { race.autopilot = !!on; },
  tick() { race.tick(); },
  set(on) { on.forEach((v, i) => { effects[i] = v; }); panel.show(); },
  state() {
    const car = race.player;
    return { on: started, over: race.finished, n: race.step, s: car.s, d: car.d, v: car.v, x: car.x, place: race.position, lv: [...effects] };
  },
  draw: drawFrame,
  // looks down on the road every 20 m, straight and at a slant, from near and far; returns the places with holes
  holes() {
    const found = [];
    for (let s = 5; s < stage.track.length - 5; s += 20) {
      const { x, z } = stage.track.middle(s), y = stage.roadY(s);
      for (const [dx, up, dz] of [[0.1, 30, 0], [30, 30, 0], [0, 30, -30], [0.1, 160, 0], [90, 160, 90]]) {
        const count = view.countHoles([x + dx, y + up, z + dz], [x, y, z]);
        if (count) found.push([s, dx, up, dz, count]);
      }
    }
    return found;
  },
  // a picture of the ground at s from `up` metres above and `back` metres to the side, without blur and fog
  look(s, up, back) {
    const m = { ...stage.track.middle(s) }, y = stage.roadY(s);
    const shot = { eye: [m.x - Math.cos(m.h) * back, y + up, m.z - Math.sin(m.h) * back], target: [m.x, y, m.z], fov: 60, roll: 0 };
    const on = [0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 1];
    view.draw({ poseAt: race.poseAt, shotAt: () => shot, time: race.time, dt: 1 / 60, landings: [], effects: on });
    return canvas.toDataURL('image/jpeg', 0.92);
  },
  renderer: view.renderer,
};
