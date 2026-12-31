import { describe, expect, test } from 'vitest';
import { createStage } from '../../src/core/stage.js';
import { newCar, stepCar } from '../../src/core/physics.js';
import { Race } from '../../src/core/race.js';
import description from '../../stages/test.js';

const stage = createStage(description);
const drive = (seconds, setup = () => {}) => {
  const race = new Race(stage);
  setup(race);
  for (let i = 0; i < seconds * 120; i++) race.tick();
  return race;
};

describe('physics', () => {
  test('a car left alone on the road settles on the ground', () => {
    const car = newCar(stage, 400, 0, 0);
    for (let i = 0; i < 360; i++) stepCar(stage, car, { steer: 0, throttle: 0, brake: 0, handbrake: 0 }, 1 / 120);
    expect(Math.abs(car.y - car.gy)).toBeLessThan(0.05);
    expect(Object.values(car).every(Number.isFinite)).toBe(true);
  });
  test('gas speeds it up, brakes slow it down', () => {
    const car = newCar(stage, 400, 0, 20), input = { steer: 0, throttle: 1, brake: 0, handbrake: 0 };
    for (let i = 0; i < 60; i++) stepCar(stage, car, input, 1 / 120);
    const fast = car.v;
    expect(fast).toBeGreaterThan(22);
    for (let i = 0; i < 60; i++) stepCar(stage, car, { ...input, throttle: 0, brake: 1 }, 1 / 120);
    expect(car.v).toBeLessThan(fast - 3);
  });
});

describe('race', () => {
  test('the same race comes out exactly the same twice', () => {
    const run = () => drive(20, (r) => { r.controls.gas = 1; }).cars.map((c) => [c.x, c.y, c.z, c.h]);
    expect(run()).toEqual(run());
  });
  test('the automatic driver finishes without leaving the road', () => {
    const race = new Race(stage);
    race.autopilot = true;
    let worst = 0, where = 0, slowest = 99;
    while (!race.finished && race.time < 150) {
      race.tick();
      const { d, s, v } = race.player;
      if (Math.abs(d) > worst) { worst = Math.abs(d); where = s; }
      slowest = Math.min(slowest, v);
    }
    console.log(`finished in ${race.finishTime.toFixed(2)} s, furthest from the middle ${worst.toFixed(2)} m at ${where.toFixed(0)} m, slowest ${(slowest * 2.237).toFixed(0)} mph`);
    expect(race.finished).toBe(true);
    expect(race.finishTime).toBeGreaterThan(60);
    expect(race.finishTime).toBeLessThan(120);
    expect(worst).toBeLessThan(3.6);
  });
  test('memory matches the car, and reaches back before the start', () => {
    const race = drive(5);
    expect(race.poseAt(0, race.time).s).toBeCloseTo(race.player.s, 1);
    const fresh = new Race(stage), p = fresh.poseAt(0, -1);
    expect(Math.hypot(p.x - fresh.player.x, p.z - fresh.player.z)).toBeCloseTo(24, 0);
  });
  test('cars never end up inside each other', () => {
    const race = new Race(stage);
    race.autopilot = true;
    let closest = 9;
    for (let i = 0; i < 90 * 120; i++) {
      race.tick();
      for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) {
        const [p, q] = [race.cars[a], race.cars[b]];
        if (Math.abs(p.s - q.s) < 3.8) closest = Math.min(closest, Math.abs(p.d - q.d));
      }
    }
    expect(closest).toBeGreaterThan(1.2);
  });
});
