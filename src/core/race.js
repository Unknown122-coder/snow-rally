// The race: four cars, the player's input, bumping, and a short memory of where every car has just been.
// Car 0 is the player. Milestone 3 replaces the rivals with ghosts.
import { STEPS_PER_SECOND, newCar, stepCar } from './physics.js';
import { pilot } from './pilot.js';

const REMEMBER = 512; // steps, a little over four seconds
const LANES = [0, -1.38, 1.38, -1.38];
const DT = 1 / STEPS_PER_SECOND;

// What drawing needs to know about a car at a moment.
const POSE = ['x', 'y', 'z', 'h', 'p', 'q', 'st', 'v', 'sl', 'air', 'dist', 'gy', 's', 'd'];
const pose = (car) => Object.fromEntries(POSE.map((k) => [k, car[k]]));
const copyPose = (to, from) => { for (const k of POSE) to[k] = from[k]; };

export class Race {
  constructor(stage) {
    this.stage = stage;
    this.controls = { left: 0, right: 0, gas: 0, brake: 0, handbrake: 0 };
    this.autopilot = false; // the computer drives the player's car
    this.reset();
  }

  reset() {
    const { stage } = this, { start } = stage;
    this.cars = [newCar(stage, start, 0.6, 24), newCar(stage, start + 22, -1.4, 26), newCar(stage, start + 52, 1.4, 27), newCar(stage, start + 95, -1.4, 28)];
    this.past = this.cars.map((car) => Array.from({ length: REMEMBER }, () => pose(car)));
    this.step = 0;
    this.landings = []; // [second, car, how hard]
    this.finished = false;
    this.finishTime = 0;
  }

  get time() { return this.step / STEPS_PER_SECOND; }
  get player() { return this.cars[0]; }
  get position() { return 1 + this.cars.slice(1).filter((car) => car.s > this.player.s).length; }

  playerInput(car) {
    const c = this.controls;
    const steer = (c.right ? 1 : 0) - (c.left ? 1 : 0);
    const help = pilot(this.stage, car, car.d, car.v).steer; // keeps the car along the road
    return {
      steer: steer ? steer * 0.62 + help * 0.45 : help * 0.92,
      throttle: c.gas ? (car.v > 60 ? 0.3 : 1) : 0.08,
      brake: c.brake ? 1 : 0,
      handbrake: c.handbrake ? 1 : 0,
    };
  }

  computerInput(car, i, playerS) {
    const { stage } = this, { s } = car;
    const lane = LANES[i] + 0.2 * Math.sin(s / 31 + i * 2);
    if (i === 0) return pilot(stage, car, lane, this.finished ? 30 : 46);
    const gap = s - playerS;
    const speed = gap > 110 ? 37 : gap > 45 ? 42 : gap < -25 ? 45 : 44.5; // rivals wait for you, and catch up
    return pilot(stage, car, lane, speed + Math.min(0, this.time * 4 - 16));
  }

  tick() {
    this.step++;
    const playerS = this.player.s;
    this.cars.forEach((car, i) => {
      const own = i === 0 && !this.autopilot && !this.finished;
      const input = own ? this.playerInput(car) : this.computerInput(car, i, playerS);
      car.throttle = input.throttle;
      stepCar(this.stage, car, input, DT);
      if (car.hit > 2) this.landings.push([this.time, i, car.hit]);
    });
    this.bump();
    this.cars.forEach((car, i) => copyPose(this.past[i][this.step % REMEMBER], car));
    if (this.landings.length > 30) this.landings.shift();

    const me = this.player;
    if (Math.abs(me.d) > 26 || Math.abs(me.sl) > 1.3) this.backOnRoad();
    if (!this.finished && me.s > this.stage.finish) {
      this.finished = true;
      this.finishTime = this.time;
      this.finishPosition = this.position;
    }
  }

  bump() {
    for (let i = 0; i < this.cars.length; i++) {
      for (let j = i + 1; j < this.cars.length; j++) {
        const a = this.cars[i];
        const b = this.cars[j];
        const across = b.d - a.d; // measured along the road, so it also works in corners
        if (Math.abs(b.s - a.s) >= 3.9 || Math.abs(across) >= 1.88) continue;
        const push = (1.88 - Math.abs(across)) * 0.5 * Math.sign(across || 1);
        const h = this.stage.track.heading((a.s + b.s) / 2), rx = Math.cos(h), rz = Math.sin(h);
        for (const [car, p] of [[a, -push], [b, push]]) {
          car.x += rx * p;
          car.z += rz * p;
          car.vx += rx * p * 3;
          car.vz += rz * p * 3;
          Object.assign(car, this.stage.track.locate(car.x, car.z, car.s));
        }
      }
    }
  }

  backOnRoad() {
    const car = this.player;
    Object.assign(car, newCar(this.stage, car.s, 0, 18), { dist: car.dist });
    for (const p of this.past[0]) copyPose(p, car);
  }

  // Where car i was at a second, up to four seconds back. Between two steps it is mixed from both.
  poseAt = (i, time) => {
    const at = Math.max(this.step - REMEMBER + 2, Math.min(this.step - 0.001, time * STEPS_PER_SECOND));
    const past = this.past[i];
    if (at <= 0) {
      // before the start: drive backwards in a straight line
      const p = { ...past[0] };
      p.x += Math.sin(p.h) * p.v * time;
      p.z -= Math.cos(p.h) * p.v * time;
      return p;
    }
    const k = Math.floor(at);
    const mix = at - k;
    const a = past[k % REMEMBER];
    const b = past[Math.min(this.step, k + 1) % REMEMBER];
    const p = {};
    for (const key of POSE) p[key] = a[key] + (b[key] - a[key]) * mix;
    return p;
  };
}
