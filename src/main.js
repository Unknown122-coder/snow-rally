// Starts the game and runs it: steps the race, then draws it.
import './style.css';
import { STEPS_PER_SECOND } from './core/physics.js';
import { Race } from './core/race.js';
import { createView } from './render/view.js';
import { chaseCamera } from './game/camera.js';
import { listenToKeys } from './game/input.js';
import { createSound } from './game/audio.js';
import { createHud } from './ui/hud.js';
import { createEffectsPanel } from './ui/effects-panel.js';

const $ = (selector) => document.querySelector(selector);
const canvas = $('#stage');
const STEP = 1 / STEPS_PER_SECOND;
const DEMO_UNTIL = 1100; // metres the car drives by itself behind the title

const race = new Race();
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

const shotAt = (time) => chaseCamera(race.poseAt, time);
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
  if (!started && -race.player.z > DEMO_UNTIL) race.reset();
  drawFrame(dt);
  if (started) {
    hud.update(race);
    sound?.update(race.player);
    if (race.finished && $('#result').hidden) hud.showResult(race);
  }
  watchSpeed(dt);
}

try {
  view = await createView(canvas, (message) => { $('#loading').textContent = message; });
  fitWindow();
  addEventListener('resize', fitWindow);
  race.autopilot = true;
  document.body.classList.add('ready');
  requestAnimationFrame(frame);
} catch (error) {
  $('#loading').textContent = 'The game could not start. It needs a browser with WebGL 2 and a graphics chip.';
  throw error;
}

// For the tools and the browser tests (tools/capture.mjs, tools/profile.mjs, tests/browser).
window.PLAY = {
  go: start,
  auto(on) { race.autopilot = !!on; },
  tick() { race.tick(); },
  set(on) { on.forEach((v, i) => { effects[i] = v; }); panel.show(); },
  state() {
    const car = race.player;
    return { on: started, over: race.finished, n: race.step, s: -car.z, v: car.v, x: car.x, place: race.position, lv: [...effects] };
  },
  draw: drawFrame,
  renderer: view.renderer,
};
