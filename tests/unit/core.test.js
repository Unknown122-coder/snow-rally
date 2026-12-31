import { describe, expect, test } from 'vitest';
import { fbm, noise, seededRandom } from '../../src/core/noise.js';
import { HALF_WIDTH, LAKE, roadX, roadY } from '../../src/core/road.js';
import { ground, surface } from '../../src/core/height.js';
import { newCar, stepCar } from '../../src/core/physics.js';
import { FINISH, Race } from '../../src/core/race.js';

const drive = (seconds, setup = () => {}) => {
  const race = new Race();
  setup(race);
  for (let i = 0; i < seconds * 120; i++) race.tick();
  return race;
};

describe('noise', () => {
  test('stays between 0 and 1 and repeats', () => {
    for (let i = 0; i < 2000; i++) {
      const x = i * 0.37 - 300;
      expect(noise(x, i)).toBe(noise(x, i));
      expect(fbm(x, i * 0.1)).toBeGreaterThanOrEqual(0);
      expect(fbm(x, i * 0.1)).toBeLessThanOrEqual(1);
    }
    const a = seededRandom(5), b = seededRandom(5);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
});

describe('ground', () => {
  test('the road is driveable: no step higher than 12 cm in half a metre', () => {
    for (let s = 0; s < 2400; s += 0.5) {
      const rise = Math.abs(ground(0, s + 0.5) - ground(0, s));
      expect(rise).toBeLessThan(0.12);
    }
  });
  test('banks stand above the road', () => {
    let higher = 0, all = 0;
    for (let s = 100; s < 1100; s += 5) for (const d of [-4.2, 4.2]) { all++; if (ground(d, s) > ground(0, s) + 0.1) higher++; }
    expect(higher / all).toBeGreaterThan(0.95);
  });
  test('wheels stand on the ice, never under it', () => {
    const s = (LAKE.from + LAKE.to) / 2;
    for (let d = -40; d <= 40; d += 2) expect(surface(d, s)).toBeGreaterThanOrEqual(LAKE.y);
    expect(Math.abs(roadY(s) - LAKE.y)).toBeLessThan(0.1);
  });
});

describe('physics', () => {
  test('a car left alone on the road settles on the ground', () => {
    const car = newCar(300, 0, 0);
    for (let i = 0; i < 360; i++) stepCar(car, { steer: 0, throttle: 0, brake: 0, handbrake: 0 }, 1 / 120);
    expect(Math.abs(car.y - car.gy)).toBeLessThan(0.05);
    expect(Object.values(car).every(Number.isFinite)).toBe(true);
  });
  test('gas speeds it up, brakes slow it down', () => {
    const car = newCar(300, 0, 20);
    const input = { steer: 0, throttle: 1, brake: 0, handbrake: 0 };
    for (let i = 0; i < 120; i++) stepCar(car, input, 1 / 120);
    const fast = car.v;
    expect(fast).toBeGreaterThan(26);
    for (let i = 0; i < 120; i++) stepCar(car, { ...input, throttle: 0, brake: 1 }, 1 / 120);
    expect(car.v).toBeLessThan(fast - 6);
  });
});

describe('race', () => {
  test('the same race comes out exactly the same twice', () => {
    const run = () => drive(20, (r) => { r.controls.gas = 1; }).cars.map((c) => [c.x, c.y, c.z, c.h]);
    expect(run()).toEqual(run());
  });
  test('the automatic driver finishes, on the road', () => {
    const race = new Race();
    race.autopilot = true;
    let worst = 0;
    while (!race.finished && race.time < 90) {
      race.tick();
      worst = Math.max(worst, Math.abs(race.player.x - roadX(-race.player.z)));
    }
    expect(race.finished).toBe(true);
    expect(-race.player.z).toBeGreaterThan(FINISH);
    expect(race.finishTime).toBeGreaterThan(45);
    expect(race.finishTime).toBeLessThan(65);
    expect(worst).toBeLessThan(HALF_WIDTH);
  });
  test('memory matches the car, and reaches back before the start', () => {
    const race = drive(5);
    expect(race.poseAt(0, race.time).z).toBeCloseTo(race.player.z, 2);
    const fresh = new Race();
    expect(fresh.poseAt(0, -1).z).toBeGreaterThan(fresh.player.z + 20);
  });
  test('cars never end up inside each other', () => {
    const race = new Race();
    race.autopilot = true;
    for (let i = 0; i < 40 * 120; i++) {
      race.tick();
      for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) {
        const [p, q] = [race.cars[a], race.cars[b]];
        if (Math.abs(p.z - q.z) < 3.8) expect(Math.abs(p.x - q.x)).toBeGreaterThan(1.5);
      }
    }
  });
});
