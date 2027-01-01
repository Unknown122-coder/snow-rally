// One run through a stage: countdown, clock, checkpoints, finish, getting back on the road.
// It also remembers the last four seconds of the car, for the camera, the snow spray and the motion blur.
import { STEPS_PER_SECOND, newCar, stepCar } from './physics.js';
import { pilot } from './pilot.js';
import { Recorder, playBack } from './ghost.js';
import { clamp, lerp } from './math.js';

const DT = 1 / STEPS_PER_SECOND;
const REMEMBER = 512; // steps, a little over four seconds
const COUNTDOWN = 3; // seconds
const TOO_FAR = 25; // metres from the road
const STUCK_AFTER = 3, STUCK_WITHIN = 4; // no more than 4 metres along the road in 3 seconds

// Three ways to drive.
//   full:  it drives the road and brakes for corners; your keys move the car across the road
//   light: you steer; a key always turns the car. It trims your steering to the corner, lines the car up
//          with the road when you let go, and lifts the gas and brakes when you are too fast to make the next corner
//   off:   nothing between you and the car, and wider drifts
export const HELP = {
  full: { calm: 1, lane: 2.8 },
  light: { calm: 0.7, follow: 0.35, ease: 0.5, least: 0.75, lift: 1.05, slow: 1.12 },
  off: { calm: 0 },
};

// Keys are on or off, a steering wheel is not: it turns towards the key, and back faster. Full turns a second.
export const WHEEL = { turn: 5, back: 10 };

// What drawing needs to know about a car at a moment.
const POSE = ['x', 'y', 'z', 'h', 'p', 'q', 'st', 'v', 'sl', 'air', 'dist', 'gy', 's', 'd'];
const pose = (car) => Object.fromEntries(POSE.map((k) => [k, car[k]]));
const copyPose = (to, from) => { for (const k of POSE) to[k] = from[k]; };

export class Run {
  constructor(stage) {
    this.stage = stage;
    this.controls = { left: 0, right: 0, gas: 0, brake: 0, handbrake: 0 };
    this.help = 'light';
    this.autopilot = false; // the computer drives
    this.pace = 1; // and how fast it dares to take corners
    this.best = null; // the run to beat: { time, splits, samples, ... }
    this.ghost = null;
    this.restart();
  }

  // Back to the start line. countdown = false: the clock starts at once
  restart({ countdown = true } = {}) {
    const { stage } = this;
    this.car = newCar(stage, stage.start, 0, 0);
    this.past = Array.from({ length: REMEMBER }, () => pose(this.car));
    this.step = 0; // since the car was put on the line
    this.go = countdown ? COUNTDOWN * STEPS_PER_SECOND : 0; // the step at which the clock starts
    this.landings = []; // [second, how hard]; also crashes, they throw up snow as well
    this.splits = []; // seconds at each checkpoint passed
    this.resets = 0;
    this.wheel = 0; // where your steering wheel is, -1 to 1
    this.finishTime = null;
    this.recorder = new Recorder();
    this.recorder.add(0, this.car, 0);
    this.watch = { step: this.go, s: this.car.s };
  }

  // How many metres the ghost is ahead of you, negative when it is behind. null: no ghost
  get ghostLead() {
    const ghost = this.ghostAt(this.time);
    return ghost && ghost.s - this.car.s;
  }

  // Sets the run to race against, or null.
  race(best) {
    this.best = best;
    this.ghost = best ? playBack(best) : null;
  }

  get time() { return this.step * DT; } // for drawing
  get clock() { return this.finishTime ?? Math.max(0, this.step - this.go) * DT; }
  get countdown() { return Math.max(0, this.go - this.step) * DT; }
  get finished() { return this.finishTime !== null; }
  // At the last checkpoint: seconds behind the best run, negative when ahead. null when there is nothing to compare
  get gap() {
    if (this.finished) return this.best ? this.finishTime - this.best.time : null;
    const i = this.splits.length - 1;
    return i >= 0 && this.best ? this.splits[i] - this.best.splits[i] : null;
  }

  input() {
    const { controls: c, car, stage } = this;
    if (this.finished) return { steer: pilot(stage, car, 0, 20).steer, throttle: 0, brake: 0.7, handbrake: 0 };
    if (this.autopilot) return pilot(stage, car, 0, 46, this.pace);
    const help = HELP[this.help], key = (c.right ? 1 : 0) - (c.left ? 1 : 0);
    const rate = (key && key * this.wheel >= 0 ? WHEEL.turn : WHEEL.back) * DT;
    const wheel = (this.wheel += clamp(key - this.wheel, -rate, rate));
    const input = { steer: wheel, throttle: c.gas ? 1 : 0, brake: c.brake ? 1 : 0, handbrake: c.handbrake ? 1 : 0, calm: help.calm };
    if (this.help === 'full') {
      const guide = pilot(stage, car, wheel * help.lane, 99);
      input.steer = guide.steer;
      input.throttle = Math.min(input.throttle, guide.throttle);
      input.brake = Math.max(input.brake, guide.brake);
      if (Math.abs(guide.steer) < 0.3) input.handbrake = 0; // only for corners
    } else if (this.help === 'light') {
      const guide = pilot(stage, car, car.d * 0.7, car.v).steer;
      const follow = help.follow + 0.5 * Math.min(1, Math.abs(car.sl) * 5); // more while it still slides
      const free = clamp(guide, -follow, follow); // no key: back in line with the road
      const trimmed = Math.abs(lerp(wheel, guide * wheel > 0 ? guide : 0, help.ease));
      const held = Math.sign(wheel) * Math.max(Math.abs(wheel) * help.least, trimmed); // a key: yours, trimmed a little to the corner
      input.steer = lerp(free, held, Math.abs(wheel));
      const limit = stage.speedLimit(car.s + 0.3 * car.v);
      if (car.v > limit * help.lift) input.throttle = 0;
      input.brake = Math.max(input.brake, clamp((car.v - limit * help.slow) * 0.3));
    }
    return input;
  }

  tick() {
    const { car, stage, controls: c } = this;
    this.step++;
    if (this.step > this.go) {
      const input = this.input();
      car.throttle = input.throttle;
      stepCar(stage, car, input, DT);
    } else car.throttle = c.gas ? 1 : 0; // held on the line, the engine may roar
    const hard = Math.max(car.hit, car.crash * 0.6);
    if (hard > 2) this.landings.push([this.time, hard]);
    if (this.landings.length > 30) this.landings.shift();

    if (this.step > this.go && !this.finished) this.keepRules();
    copyPose(this.past[this.step % REMEMBER], car);
  }

  keepRules() {
    const { car, stage, controls: c } = this, clock = this.step - this.go;
    if (Math.abs(car.d) > TOO_FAR) this.backOnRoad();
    const trying = c.gas || this.autopilot, { watch } = this;
    if (!trying || Math.abs(car.s - watch.s) > STUCK_WITHIN) Object.assign(watch, { step: this.step, s: car.s });
    else if (this.step - watch.step > STUCK_AFTER * STEPS_PER_SECOND) this.backOnRoad();

    this.recorder.add(clock, car, c.left | (c.right << 1) | (c.gas << 2) | (c.brake << 3) | (c.handbrake << 4));
    if (this.splits.length < stage.checkpoints.length && car.s >= stage.checkpoints[this.splits.length]) this.splits.push(clock * DT);
    if (car.s >= stage.finish) this.finishTime = clock * DT;
  }

  // The player's reset: on the road where you left it, standing still.
  backOnRoad() {
    if (this.step <= this.go || this.finished) return;
    const { car } = this;
    Object.assign(car, newCar(this.stage, car.s, 0, 0), { dist: car.dist });
    for (const p of this.past) copyPose(p, car);
    this.watch = { step: this.step, s: car.s };
    this.resets++;
  }

  // The finished run, ready to be saved and raced against.
  result() {
    return { time: this.finishTime, splits: [...this.splits], resets: this.resets, help: this.help, stage: this.stage.signature, ...this.recorder.pack() };
  }

  // Where the car was at a second, up to four seconds back. Between two steps it is mixed from both.
  poseAt = (time) => {
    const at = clamp(time * STEPS_PER_SECOND, Math.max(0, this.step - REMEMBER + 2), this.step);
    const k = Math.min(Math.floor(at), Math.max(0, this.step - 1)), mix = at - k;
    const a = this.past[k % REMEMBER], b = this.past[Math.min(this.step, k + 1) % REMEMBER], p = {};
    for (const key of POSE) p[key] = a[key] + (b[key] - a[key]) * mix;
    return p;
  };

  // Where the ghost was at that second. null: there is none, or it has finished
  ghostAt = (time) => this.ghost?.(time - this.go * DT) ?? null;
}

// A steady run by the automatic driver: someone to race before you have a time of your own.
export function paceCar(stage) {
  const run = new Run(stage);
  run.autopilot = true;
  run.pace = 0.8;
  run.restart({ countdown: false });
  while (!run.finished && run.time < 600) run.tick();
  return { ...run.result(), pace: true };
}
