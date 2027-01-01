// Starts the game and runs it: steps the race, then draws it.
import './style.css';
import { STEPS_PER_SECOND } from './core/physics.js';
import { HELP, Run, paceCar } from './core/run.js';
import { createStage } from './core/stage.js';
import testStage from '../stages/test.js';
import { createView } from './render/view.js';
import { chaseCamera } from './game/camera.js';
import { listenToKeys } from './game/input.js';
import { createSound } from './game/audio.js';
import { loadBest, loadSetting, saveBest, saveSetting } from './game/storage.js';
import { createHud, formatTime } from './ui/hud.js';
import { createEffectsPanel } from './ui/effects-panel.js';

const $ = (selector) => document.querySelector(selector);
const canvas = $('#stage');
const STEP = 1 / STEPS_PER_SECOND;

const stage = createStage(testStage);
const run = new Run(stage);
const effects = [0, ...Array(12).fill(1)];
let pixels = Number(new URLSearchParams(location.search).get('mp')) || 1.3; // millions of pixels to draw at most
let started = false, sound = null, view = null;
let best = null; // your best run, the ghost of the next start
let pace = null; // the automatic driver's run, the ghost until then

function fitWindow() {
  const wanted = innerWidth * innerHeight * devicePixelRatio ** 2;
  const scale = Math.min(1, Math.sqrt((pixels * 1e6) / wanted)) * devicePixelRatio;
  view.setSize(Math.max(2, Math.round(innerWidth * scale)), Math.max(2, Math.round(innerHeight * scale)));
}

const hud = createHud(stage);
const panel = createEffectsPanel(effects);

run.help = loadSetting('help', Object.keys(HELP), 'light');
for (const choice of document.querySelectorAll('#help input')) {
  choice.onchange = () => setHelp(choice.value);
}
function setHelp(name) {
  run.help = name;
  saveSetting('help', name);
  for (const choice of document.querySelectorAll('#help input')) choice.checked = choice.value === name;
}
setHelp(run.help);

// To the start line. The ghost is your best run, or the pace car until you have one.
function restart() {
  run.race(best ?? pace);
  run.restart();
  hud.hideResult();
}

function start() {
  if (started || !view) return;
  started = true;
  run.autopilot = false;
  restart();
  document.body.classList.add('driving');
  document.activeElement?.blur();
  try { sound = createSound(); } catch { /* the game also works without sound */ }
}

function finish() {
  hud.showResult(run);
  if (best && best.time <= run.finishTime) return;
  best = run.result();
  saveBest(stage, best);
}

listenToKeys(run.controls, (e) => {
  if (!started) { if (e.code === 'Enter' && e.target.id !== 'go') start(); return; }
  panel.handleKey(e);
  if (e.code === 'KeyR') run.finished ? restart() : run.backOnRoad();
  if (e.code === 'Enter' && e.target.id !== 'again') restart();
  if (e.code === 'KeyH') {
    const names = Object.keys(HELP);
    setHelp(names[(names.indexOf(run.help) + 1) % names.length]);
    hud.say(`Steering help: ${run.help}`);
  }
  if (e.code === 'KeyM') sound?.toggleMute();
});
$('#go').onclick = start;
$('#again').onclick = (e) => { restart(); e.currentTarget.blur(); };

const shotAt = (time) => chaseCamera(stage, run.poseAt, time);
let ghostHidden = false; // for the tests
const drawFrame = (dt) => view.draw({ poseAt: run.poseAt, ghostAt: ghostHidden ? () => null : run.ghostAt, shotAt, time: run.time, dt: Math.max(dt, STEP), landings: run.landings, effects });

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
    run.tick();
    owed -= STEP;
  }
  if (!started && run.finished) run.restart({ countdown: false }); // the demo behind the title starts over
  drawFrame(dt);
  if (started) {
    hud.update(run);
    sound?.update(run.car);
    if (run.finished && $('#result').hidden) finish();
  }
  watchSpeed(dt);
}

try {
  [view, best] = await Promise.all([
    createView(canvas, stage, (message) => { $('#loading').textContent = message; }),
    loadBest(stage),
  ]);
  pace = paceCar(stage);
  $('#best').textContent = best ? `Your best: ${formatTime(best.time)}` : `Time to beat: ${formatTime(pace.time)}`;
  fitWindow();
  addEventListener('resize', fitWindow);
  run.autopilot = true;
  run.restart({ countdown: false });
  document.body.classList.add('ready');
  requestAnimationFrame(frame);
} catch (error) {
  $('#loading').textContent = 'The game could not start. It needs a browser with WebGL 2 and a graphics chip.';
  throw error;
}

// For the tools and the browser tests (tools/profile.mjs, tests/browser).
window.PLAY = {
  go: start,
  auto(on) { run.autopilot = !!on; },
  tick() { run.tick(); },
  hideGhost(hidden) { ghostHidden = hidden; },
  backOnRoad() { run.backOnRoad(); },
  set(on) { on.forEach((v, i) => { effects[i] = v; }); panel.show(); },
  state() {
    const { car, clock, splits, resets } = run, ghost = run.ghostAt(run.time);
    return { on: started, over: run.finished, n: run.step, clock, splits, resets, help: run.help, s: car.s, d: car.d, v: car.v, x: car.x, ghost: ghost && ghost.s, best: best && best.time, lv: [...effects] };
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
    view.draw({ poseAt: run.poseAt, ghostAt: () => null, shotAt: () => shot, time: run.time, dt: 1 / 60, landings: [], effects: on });
    return canvas.toDataURL('image/jpeg', 0.92);
  },
  renderer: view.renderer,
};
