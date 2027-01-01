import { beforeAll, describe, expect, test } from 'vitest';
import { createStage } from '../../src/core/stage.js';
import { newCar, stepCar } from '../../src/core/physics.js';
import { HELP, Run, paceCar } from '../../src/core/run.js';
import { playBack } from '../../src/core/ghost.js';
import description from '../../stages/test.js';

const stage = createStage(description);
const NOTHING = { steer: 0, throttle: 0, brake: 0, handbrake: 0 };
const start = (setup = () => {}, options) => {
  const run = new Run(stage);
  setup(run);
  run.restart(options);
  return run;
};
const tick = (run, seconds) => { for (let i = 0; i < Math.round(seconds * 120); i++) run.tick(); return run; };
const toTheEnd = (run, each = () => {}) => {
  while (!run.finished && run.time < 300) { each(run); run.tick(); }
  return run;
};

describe('physics', () => {
  test('a car left alone on the road settles on the ground and stays there', () => {
    const car = newCar(stage, 400, 0, 0);
    for (let i = 0; i < 360; i++) stepCar(stage, car, { ...NOTHING, brake: 1, handbrake: 1 }, 1 / 120);
    expect(Math.abs(car.y - car.gy)).toBeLessThan(0.05);
    expect(Math.abs(car.s - 400)).toBeLessThan(0.1);
    expect(Object.values(car).every(Number.isFinite)).toBe(true);
  });
  test('gas speeds it up, brakes slow it down, less on ice', () => {
    const after = (s, input) => { const car = newCar(stage, s, 0, 20); for (let i = 0; i < 60; i++) stepCar(stage, car, { ...NOTHING, ...input }, 1 / 120); return car.v; };
    const onIce = (stage.lake.from + stage.lake.to) / 2;
    expect(after(1480, { throttle: 1 })).toBeGreaterThan(22);
    expect(after(1480, { brake: 1 })).toBeLessThan(17);
    expect(after(onIce, { brake: 1 })).toBeGreaterThan(after(1480, { brake: 1 }) + 1);
  });
  test('the handbrake turns the car further', () => {
    const open = { ...stage, solidNear: () => [] };
    const turned = (handbrake) => {
      const car = newCar(stage, 1480, 0, 20), h = car.h;
      for (let i = 0; i < 60; i++) stepCar(open, car, { steer: 1, throttle: 0.3, brake: 0, handbrake }, 1 / 120);
      return car.h - h;
    };
    expect(turned(1)).toBeGreaterThan(turned(0) * 1.3);
  });
});

describe('trees and rocks', () => {
  const tree = stage.trees.near.find((t) => t.position.y > 0), rock = stage.rocks.flat()[0];
  const driveInto = (x, z, aside) => {
    const car = newCar(stage, 400, 0, 0);
    Object.assign(car, { h: 0, x: x + aside, z: z + 8, vx: 0, vz: -20 });
    Object.assign(car, stage.locate(car.x, car.z));
    car.y = car.gy = stage.surface(car.x, car.z, car.s, car.d);
    const only = { ...stage, solidNear: (px, pz) => stage.solidNear(px, pz).filter((p) => p.x === x && p.z === z) };
    let crash = 0;
    for (let i = 0; i < 90; i++) { stepCar(only, car, NOTHING, 1 / 120); crash = Math.max(crash, car.crash); }
    return { car, crash };
  };
  test('a tree stops a car dead', () => {
    const { car, crash } = driveInto(tree.position.x, tree.position.z, 0);
    expect(crash).toBeGreaterThan(12);
    expect(car.v).toBeLessThan(2);
    expect(car.z).toBeGreaterThan(tree.position.z + 2);
  });
  test('a hit with the corner turns it, a miss does nothing', () => {
    expect(Math.abs(driveInto(tree.position.x, tree.position.z, 0.8).car.h)).toBeGreaterThan(0.1);
    expect(driveInto(tree.position.x, tree.position.z, 2).crash).toBe(0);
  });
  test('a rock is solid too', () => expect(driveInto(rock.x, rock.z, 0).crash).toBeGreaterThan(10));
  test('none of them stands on the road', () => {
    for (let s = 0; s < stage.track.length; s += 2) {
      const { x, z } = stage.track.point(s, 0);
      for (const p of stage.solidNear(x, z)) expect(Math.hypot(p.x - x, p.z - z) - p.radius).toBeGreaterThan(3);
    }
  });
});

describe('a run', () => {
  let first;
  beforeAll(() => { first = toTheEnd(start((r) => { r.autopilot = true; })); });

  test('the car is held during the countdown, then the clock starts', () => {
    const run = tick(start((r) => { r.controls.gas = 1; }), 2.9);
    expect(run.car.v).toBe(0);
    expect(run.clock).toBe(0);
    expect(run.countdown).toBeCloseTo(0.1);
    tick(run, 2.1);
    expect(run.clock).toBeCloseTo(2);
    expect(run.car.v).toBeGreaterThan(10);
  });
  test('the automatic driver finishes without leaving the road', () => {
    let worst = 0;
    const run = toTheEnd(start((r) => { r.autopilot = true; }), (r) => { worst = Math.max(worst, Math.abs(r.car.d)); });
    expect(run.finished).toBe(true);
    expect(run.resets).toBe(0);
    expect(worst).toBeLessThan(3);
    expect(run.finishTime).toBeGreaterThan(65);
    expect(run.finishTime).toBeLessThan(90);
    expect(run.finishTime).toBe(first.finishTime); // and the same every time
    expect(run.splits).toEqual(first.splits);
  });
  test('three checkpoints, in order, before the finish; then the clock stops and the car slows down', () => {
    expect(first.splits).toHaveLength(3);
    expect([...first.splits, first.finishTime]).toEqual([...first.splits, first.finishTime].sort((a, b) => a - b));
    const run = toTheEnd(start((r) => { r.autopilot = true; })), { clock } = run;
    tick(run, 12);
    expect(run.clock).toBe(clock);
    expect(run.car.v).toBeLessThan(1);
    expect(run.car.s).toBeLessThan(stage.track.length - 5);
  });
  test('the ghost is where the car was', () => {
    const run = start((r) => { r.autopilot = true; }), ghost = playBack(first.result());
    for (const seconds of [0, 5, 20, 50]) {
      while (run.clock < seconds) run.tick();
      const g = ghost(run.clock);
      expect(Math.hypot(g.x - run.car.x, g.z - run.car.z)).toBeLessThan(0.3);
      expect(g.s).toBeCloseTo(run.car.s, 0);
    }
    expect(ghost(first.finishTime + 1)).toBe(null);
  });
  test('the gap at a checkpoint compares with the best run', () => {
    const run = start((r) => { r.autopilot = true; r.race({ ...first.result(), splits: first.splits.map((t) => t + 1.5), time: first.finishTime - 2 }); });
    expect(run.gap).toBe(null);
    while (run.splits.length < 1) run.tick();
    expect(run.gap).toBeCloseTo(-1.5);
    expect(toTheEnd(run).gap).toBeCloseTo(2);
  });
  test('a reset puts the car on the road, standing still, no further on', () => {
    const run = tick(start((r) => { r.autopilot = true; }), 12), { s } = run.car;
    run.backOnRoad();
    expect([run.car.v, run.car.d, run.resets]).toEqual([0, 0, 1]);
    expect(run.car.s).toBeCloseTo(s);
  });
  test('it resets by itself when stuck, but not when you choose to wait', () => {
    const run = tick(start((r) => { r.controls.gas = 1; }, { countdown: false }), 3);
    const { x, z, h } = run.car, wall = [{ x: x + Math.sin(h) * 7.2, z: z - Math.cos(h) * 7.2, radius: 5, top: Infinity }];
    run.stage = { ...stage, solidNear: () => wall };
    tick(run, 4);
    expect(run.resets).toBeGreaterThan(0);
    expect(tick(start(() => {}, { countdown: false }), 20).resets).toBe(0);
  });
  // holds the right key for a second, on a straight without trees
  const hold = (help, controls, seconds = 0.6) => {
    const run = start((r) => { r.help = help; r.stage = { ...stage, solidNear: () => [] }; }, { countdown: false });
    Object.assign(run.car, newCar(stage, 1480, 0, 25));
    Object.assign(run.controls, { right: 1, ...controls });
    const { h } = run.car;
    let slide = 0;
    for (let i = 0; i < seconds * 120; i++) { run.tick(); slide = Math.max(slide, Math.abs(run.car.sl)); }
    return { turned: run.car.h - h, slide, aside: run.car.d };
  };
  test('the three kinds of help really differ', () => {
    const [full, light, off] = ['full', 'light', 'off'].map((help) => hold(help, { gas: 1 }));
    expect(full.aside).toBeLessThan(2.2); // stays on the road by itself
    expect(light.turned).toBeGreaterThan(full.turned + 0.1);
    expect(off.turned).toBeGreaterThan(light.turned + 0.08);
    expect(off.slide).toBeGreaterThan(light.slide * 1.5);
  });
  test('the handbrake turns the car but does not spin it', () => {
    for (const help of ['light', 'off']) {
      expect(hold(help, { handbrake: 1 }).turned).toBeGreaterThan(hold(help, { gas: 1 }).turned * 1.3);
      const pulled = hold(help, { handbrake: 1 }, 1), widest = 1.4; // 80 degrees, with a snow bank in the way: never backwards
      expect(pulled.slide).toBeLessThan(widest);
    }
  });
  test('a held turn drifts; let go and the car comes round to where its nose points', () => {
    const open = { ...stage, solidNear: () => [], onLake: () => true, iceAt: () => 0, surface: () => 0 }; // wide, open and flat
    for (const [help, least] of [['light', 0.2], ['off', 0.3]]) {
      const car = newCar(open, 1480, 0, 20), { calm } = HELP[help];
      const drive = (steer, seconds) => { for (let i = 0; i < seconds * 120; i++) stepCar(open, car, { ...NOTHING, steer, throttle: 1, calm }, 1 / 120); };
      drive(1, 1);
      expect(-car.sl).toBeGreaterThan(least); // the nose points into the corner
      expect(-car.sl).toBeLessThan(0.6);
      drive(0, 0.1);
      const nose = car.h, path = car.h + car.sl;
      drive(0, 1);
      expect(Math.abs(car.sl)).toBeLessThan(0.06);
      expect(Math.abs(car.turnRate)).toBeLessThan(0.1);
      expect(car.h + car.sl - path).toBeGreaterThan(2 * Math.abs(car.h - nose)); // the path moves, the nose hardly
    }
  });
  test('steering against a slide catches it, without one to the other side', () => {
    const open = { ...stage, solidNear: () => [], onLake: () => true, iceAt: () => 0, surface: () => 0 };
    const car = newCar(open, 1480, 0, 20);
    const drive = (steer, seconds) => { for (let i = 0; i < seconds * 120; i++) stepCar(open, car, { ...NOTHING, steer, throttle: 1, calm: 0 }, 1 / 120); };
    drive(1, 1);
    drive(-1, 0.3);
    let other = 0;
    for (let i = 0; i < 120; i++) { drive(0, 1 / 120); other = Math.max(other, car.sl); }
    expect(other).toBeLessThan(0.1);
  });
  test('small taps on a straight do not slide', () => {
    for (const help of ['light', 'off']) {
      const run = start((r) => { r.help = help; r.stage = { ...stage, solidNear: () => [] }; }, { countdown: false });
      Object.assign(run.car, newCar(stage, 1480, 0, 25));
      let slide = 0;
      for (let i = 0; i < 240; i++) {
        const on = i % 48 < 18, right = i % 96 < 48;
        Object.assign(run.controls, { gas: 1, right: +(on && right), left: +(on && !right) });
        run.tick();
        slide = Math.max(slide, Math.abs(run.car.sl));
      }
      expect(slide).toBeLessThan(0.09); // 5 degrees
    }
  });
  test('full help keeps you on the road whatever you press', () => {
    const run = toTheEnd(start((r) => { r.help = 'full'; r.controls.gas = 1; }), (r) => { r.controls.left = +(r.step % 700 < 300); r.controls.right = +(r.step % 500 > 350); });
    expect(run.finished).toBe(true);
    expect(run.resets).toBe(0);
  });
  test('the pace car finishes cleanly, slower than the automatic driver can', () => {
    const pace = paceCar(stage);
    expect(pace.resets).toBe(0);
    expect(pace.time).toBeGreaterThan(first.finishTime + 4);
  });
  test('without full help, crashing is never faster than braking', () => {
    for (const help of ['light', 'off']) {
      const run = toTheEnd(start((r) => { r.help = help; r.controls.gas = 1; }));
      expect(run.finishTime ?? 999).toBeGreaterThan(first.finishTime * 1.25);
    }
  });
  test('the memory matches the car, and stands still before the start', () => {
    const run = tick(start((r) => { r.autopilot = true; }), 8);
    expect(run.poseAt(run.time).s).toBeCloseTo(run.car.s, 1);
    expect(start().poseAt(-1).s).toBeCloseTo(stage.start);
  });
});
