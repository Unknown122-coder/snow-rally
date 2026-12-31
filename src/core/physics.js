// How a car drives: grip at both ends, slides when it runs out, flies when the road drops away.
// Always stepped by the same small time, 120 times a second.
import { clamp, lerp, smooth } from './math.js';
import { HALF_WIDTH } from './stage.js';

export const STEPS_PER_SECOND = 120;
const GRAVITY = 9.81;
const WHEEL_SIDE = 0.805; // metres from the middle of the car to a wheel
const REAR = 1.23; // metres behind the middle
const FRONT = -1.27;
const TOP_SPEED_IN_GEAR = [13, 22, 32, 43, 56, 72]; // metres a second

const GRIP = { road: 2.1, deepSnow: 1.5, ice: 1.45 }; // in g
const ENGINE = 12.5; // metres a second, per second
const BRAKES = 9;
const SPRING = 95;
const DAMPER = 15;

// How far the front wheels can turn at a speed.
export const steeringLimit = (speed) => lerp(0.5, 0.11, smooth(speed, 5, 45));

export function newCar(stage, s, d, speed) {
  const h = stage.track.heading(s);
  const { x, z } = stage.track.point(s, d);
  const y = stage.surface(x, z, s, d);
  return {
    x, y, z,
    s, d, // where it is on the road
    vx: Math.sin(h) * speed, vy: 0, vz: -Math.cos(h) * speed,
    h, turnRate: 0,
    p: 0, pitchRate: 0, // nose up or down
    q: 0, rollRate: 0, // leaning to a side
    st: 0, // angle of the front wheels
    v: speed,
    sl: 0, // slide: angle between where it points and where it goes
    air: 0, // seconds since the wheels left the ground
    hit: 0, // how hard it landed in this step
    gy: y, // height of the ground under it
    dist: s, // metres rolled, for turning the wheels
    gear: 3, rpm: 0.6, throttle: 0,
  };
}

// input = { throttle: 0..1, brake: 0..1, steer: -1..1, handbrake: 0 or 1 }
export function stepCar(stage, car, input, dt) {
  const fx = Math.sin(car.h);
  const fz = -Math.cos(car.h);
  const rx = Math.cos(car.h);
  const rz = Math.sin(car.h);
  const forward = car.vx * fx + car.vz * fz;
  const sideways = car.vx * rx + car.vz * rz;
  const { d } = car;

  const groundUnder = (right, back) => {
    const x = car.x - fx * back + rx * right;
    const z = car.z - fz * back + rz * right;
    const at = stage.track.locate(x, z, car.s);
    return stage.surface(x, z, at.s, at.d);
  };
  const rearRight = groundUnder(WHEEL_SIDE, REAR);
  const rearLeft = groundUnder(-WHEEL_SIDE, REAR);
  const frontRight = groundUnder(WHEEL_SIDE, FRONT);
  const frontLeft = groundUnder(-WHEEL_SIDE, FRONT);
  const average = (rearRight + rearLeft + frontRight + frontLeft) / 4;
  const groundY = car.gy + (average - car.gy) * Math.min(1, dt * 45);
  const groundRise = clamp((groundY - car.gy) / dt, -9, 9);
  car.gy = groundY;

  car.st += clamp(input.steer * steeringLimit(forward) - car.st, -2.4 * dt, 2.4 * dt);

  const push = Math.max(0, SPRING * (groundY - car.y) + DAMPER * (groundRise - car.vy) + GRAVITY);
  const touching = car.y < groundY + 0.13;
  let accelForward = 0;
  let accelSide = 0;
  car.hit = 0;

  if (touching && push > 0.5) {
    const deep = smooth(Math.abs(d), HALF_WIDTH - 0.2, HALF_WIDTH + 0.8);
    const onIce = stage.onIce(car.x, car.z);
    const grip = (onIce ? GRIP.ice : lerp(GRIP.road, GRIP.deepSnow, deep)) * GRAVITY;
    const speed = Math.max(4, Math.abs(forward));
    const slipFront = Math.atan2(sideways - FRONT * car.turnRate, speed) - car.st;
    const slipRear = Math.atan2(sideways - REAR * car.turnRate, speed);
    const rearGrip = input.handbrake ? 0.45 : 1 - 0.22 * input.throttle; // power and handbrake loosen the rear
    const forceFront = -grip * 0.5 * Math.tanh(slipFront * 8);
    const forceRear = -grip * 0.5 * rearGrip * Math.tanh((slipRear * 11) / rearGrip);
    accelSide = forceFront + forceRear;
    car.turnRate += ((-FRONT * forceFront - REAR * forceRear) / 1.55 - car.turnRate * 1.1) * dt;

    const pull = 1 - (Math.max(0, forward) / 70) ** 2;
    accelForward =
      input.throttle * ENGINE * pull * (forward < 14 ? 0.8 : 1) -
      input.brake * BRAKES * Math.sign(forward) -
      forward * 0.012 -
      deep * forward * 0.16;
    if (Math.abs(d) > 9) { // the field pushes you back towards the road
      const facing = Math.cos(car.h - stage.track.heading(car.s));
      accelSide -= Math.sign(d) * (Math.abs(d) - 9) * 4 * facing;
    }
  } else {
    car.turnRate *= 1 - 0.3 * dt;
  }

  car.vx += (fx * accelForward + rx * accelSide) * dt;
  car.vz += (fz * accelForward + rz * accelSide) * dt;
  car.h += car.turnRate * dt;
  car.x += car.vx * dt;
  car.z += car.vz * dt;
  Object.assign(car, stage.track.locate(car.x, car.z, car.s));

  if (touching) {
    if (car.air > 0.12) car.hit = Math.max(0, groundRise - car.vy);
    car.vy += (Math.min(push, 90) - GRAVITY) * dt;
    car.air = 0;
  } else {
    car.vy -= GRAVITY * dt;
    car.air += dt;
  }
  car.y += car.vy * dt;
  if (car.y < groundY - 0.16) {
    car.y = groundY - 0.16;
    car.vy = Math.max(car.vy, groundRise);
  }

  // The body follows the ground on springs, and leans with the forces.
  const flying = car.air > 0.05;
  const pitchTo = flying
    ? clamp(car.vy * 0.018, -0.1, 0.1)
    : Math.atan2((frontRight + frontLeft - rearRight - rearLeft) / 2, REAR - FRONT) + accelForward * 0.0022;
  const rollTo = flying
    ? car.q
    : Math.atan2((rearRight + frontRight - rearLeft - frontLeft) / 2, 2 * WHEEL_SIDE) + accelSide * 0.0035;
  car.pitchRate += ((pitchTo - car.p) * 220 - car.pitchRate * 19 - car.hit * 6) * dt;
  car.p += car.pitchRate * dt;
  car.rollRate += ((rollTo - car.q) * 200 - car.rollRate * 17) * dt;
  car.q += car.rollRate * dt;

  car.v = Math.hypot(car.vx, car.vz);
  car.dist += forward * dt;
  car.sl = Math.atan2(sideways, Math.max(4, forward));

  while (car.gear < 5 && car.v > TOP_SPEED_IN_GEAR[car.gear] * 0.97) car.gear++;
  while (car.gear > 0 && car.v < TOP_SPEED_IN_GEAR[car.gear - 1] * 0.8) car.gear--;
  const rpm = clamp(car.v / TOP_SPEED_IN_GEAR[car.gear], 0.22, 1) + (flying ? 0.12 : 0) * input.throttle;
  car.rpm += (rpm - car.rpm) * Math.min(1, dt * 16);
  return car;
}
