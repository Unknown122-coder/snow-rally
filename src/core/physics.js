// How a car drives: grip at both ends, slides when it runs out, flies when the road drops away.
// Always stepped by the same small time, 120 times a second.
import { clamp, lerp, smooth } from './math.js';
import { HALF_WIDTH, ICE } from './stage.js';

export const STEPS_PER_SECOND = 120;
const GRAVITY = 9.81;
const WHEEL_SIDE = 0.805; // metres from the middle of the car to a wheel
const REAR = 1.23; // metres behind the middle
const FRONT = -1.27;
const TOP_SPEED_IN_GEAR = [13, 22, 32, 43, 56, 72]; // metres a second

const POWER_SLIDE = 0.14; // how much grip full gas takes from the rear
const HANDBRAKE_GRIP = 0.28; // share of the rear grip that the handbrake leaves
const GRIP = { road: 2, deepSnow: 1.25 }; // in g; ice is a share of it
const DEEP_SNOW_DRAG = 0.5; // per second
const HANDBRAKE = 4; // metres a second, per second
const BODY = { halfWidth: 0.85, halfLength: 2.05 };
const ENGINE = 12.5; // metres a second, per second
const BRAKES = 9;
const SPRING = 95;
const DAMPER = 15;

// How far the front wheels can turn at a speed: what the tyres can use, and a little more.
export const steeringLimit = (speed) => Math.min(0.5, (2.5 * GRIP.road * GRAVITY) / Math.max(speed, 4) ** 2 + 0.07);

// Slides wider than this (radians) are pulled straight. The handbrake allows a wide one, but never a spin.
const WIDEST = { handbrake: 0.55, calm: 0.09, wild: 0.6 };
const YAW_DAMPING = 2.2;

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
    crash: 0, // how hard it ran into something in this step
    gy: y, // height of the ground under it
    dist: s, // metres rolled, for turning the wheels
    gear: 0, rpm: 0.22, throttle: 0,
  };
}

// Trees and rocks: the car is a box, they are posts. All speed towards the post is lost, and a hit off-centre turns the car.
function hitSolids(stage, car) {
  car.crash = 0;
  for (const post of stage.solidNear(car.x, car.z)) {
    if (car.y > post.top) continue; // flew over it
    const fx = Math.sin(car.h), fz = -Math.cos(car.h), rx = -fz, rz = fx;
    const dx = post.x - car.x, dz = post.z - car.z;
    const along = dx * fx + dz * fz, across = dx * rx + dz * rz;
    const nearAlong = clamp(along, -BODY.halfLength, BODY.halfLength), nearAcross = clamp(across, -BODY.halfWidth, BODY.halfWidth);
    let outAlong = nearAlong - along, outAcross = nearAcross - across, depth;
    const gap = Math.hypot(outAlong, outAcross);
    if (gap >= post.radius) continue;
    if (gap > 1e-6) { outAlong /= gap; outAcross /= gap; depth = post.radius - gap; }
    else { // the middle of the post is inside the car: leave by the nearest side
      const side = BODY.halfWidth - Math.abs(across), end = BODY.halfLength - Math.abs(along);
      outAlong = side < end ? 0 : -Math.sign(along || 1);
      outAcross = side < end ? -Math.sign(across || 1) : 0;
      depth = Math.min(side, end) + post.radius;
    }
    const nx = fx * outAlong + rx * outAcross, nz = fz * outAlong + rz * outAcross;
    car.x += nx * depth;
    car.z += nz * depth;
    const towards = -(car.vx * nx + car.vz * nz);
    if (towards <= 0) continue;
    car.vx = (car.vx + nx * towards) * 0.9;
    car.vz = (car.vz + nz * towards) * 0.9;
    car.turnRate = clamp(car.turnRate + (nearAlong * outAcross - nearAcross * outAlong) * towards * 0.12, -3, 3);
    car.crash = Math.max(car.crash, towards);
  }
}

// input = { throttle: 0..1, brake: 0..1, steer: -1..1, handbrake: 0 or 1, calm: 0..1 how early slides are stopped }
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
    const deep = stage.onLake(car.x, car.z) ? 0 : smooth(Math.abs(d), HALF_WIDTH - 0.2, HALF_WIDTH + 0.8);
    const hold = lerp(1, ICE, stage.iceAt(car.x, car.z, car.s, d)); // ice also weakens the engine and the brakes
    const grip = lerp(GRIP.road, GRIP.deepSnow, deep) * hold * GRAVITY;
    const speed = Math.max(4, Math.abs(forward));
    const slipFront = Math.atan2(sideways - FRONT * car.turnRate, speed) - car.st;
    const slipRear = Math.atan2(sideways - REAR * car.turnRate, speed);
    const rearGrip = input.handbrake ? HANDBRAKE_GRIP : 1 - POWER_SLIDE * input.throttle; // power and handbrake loosen the rear
    const forceFront = -grip * 0.5 * Math.tanh(slipFront * 8);
    const forceRear = -grip * 0.5 * rearGrip * Math.tanh((slipRear * 11) / rearGrip);
    accelSide = forceFront + forceRear;
    car.turnRate += ((-FRONT * forceFront - REAR * forceRear) / 1.55 - car.turnRate * YAW_DAMPING) * dt;

    const widest = input.handbrake ? WIDEST.handbrake : lerp(WIDEST.wild, WIDEST.calm, input.calm ?? 0);
    const slide = Math.atan2(sideways, Math.max(4, Math.abs(forward))), excess = Math.max(0, Math.abs(slide) - widest);
    if (excess > 0) car.turnRate += (Math.sign(slide) * excess * 60 - car.turnRate * 5 * Math.min(1, excess * 8)) * dt;

    const pull = 1 - (Math.max(0, forward) / 70) ** 2;
    accelForward =
      input.throttle * ENGINE * pull * (forward < 14 ? 0.8 : 1) * hold -
      clamp(forward / dt, -1, 1) * Math.min(Math.abs(forward) / dt, (input.brake * BRAKES + input.handbrake * HANDBRAKE) * hold) -
      forward * 0.012 -
      deep * forward * DEEP_SNOW_DRAG;

    // the bank beside the road is soft: it slows a car that runs into it, and leans it back towards the road
    const bank = smooth(Math.abs(d), HALF_WIDTH, HALF_WIDTH + 1) * (1 - smooth(Math.abs(d), HALF_WIDTH + 3, HALF_WIDTH + 5)) * deep;
    if (bank > 0) {
      const turn = car.h - stage.track.heading(car.s), side = Math.sign(d);
      const outwards = side * (forward * Math.sin(turn) + sideways * Math.cos(turn));
      const push = -side * bank * (Math.max(0, outwards) * 4 + 3);
      accelSide += push * Math.cos(turn);
      accelForward += push * Math.sin(turn);
    }
  } else {
    car.turnRate *= 1 - 0.3 * dt;
  }

  car.vx += (fx * accelForward + rx * accelSide) * dt;
  car.vz += (fz * accelForward + rz * accelSide) * dt;
  car.h += car.turnRate * dt;
  car.x += car.vx * dt;
  car.z += car.vz * dt;
  hitSolids(stage, car);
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
