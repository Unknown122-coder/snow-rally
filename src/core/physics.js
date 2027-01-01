// How a car drives. Steering bends the path of the car; a turn that is held also swings the tail out into a drift,
// with the nose pointing into the corner. Let go and the tyres bite: the car comes round to where the nose points,
// it does not turn back to where it was sliding. Small corrections do not slide.
// It flies when the road drops away.
// Always stepped by the same small time, 120 times a second.
import { clamp, lerp, smooth } from './math.js';
import { HALF_WIDTH, ICE } from './stage.js';

export const STEPS_PER_SECOND = 120;
const GRAVITY = 9.81;
const WHEEL_SIDE = 0.805; // metres from the middle of the car to a wheel
const REAR = 1.23; // metres behind the middle
const FRONT = -1.27;
const TOP_SPEED_IN_GEAR = [13, 22, 32, 43, 56, 72]; // metres a second

const GRIP = { road: 2, deepSnow: 1.25 }; // in g; ice is a share of it
const DEEP_SNOW_DRAG = 0.5; // per second
const HANDBRAKE = 4; // metres a second, per second
const BODY = { halfWidth: 0.85, halfLength: 2.05 };
const ENGINE = 12.5; // metres a second, per second
const BRAKES = 9;
const SPRING = 95;
const DAMPER = 15;

const TIGHTEST = 6.5; // metres, the smallest circle it can drive
const DRIFT = { wild: 0.48, calm: 0.38, handbrake: 0.3 }; // radians: the widest drift, and what the handbrake adds
const DRIFT_FROM = 0.3, DRIFT_FULL = 0.8; // how far the wheel has to be turned for one
const BUILD = { wild: 2.4, calm: 2, handbrake: 4.5 }; // how fast a drift grows and ends, full drifts a second
const RECOVER = { wild: 2.4, calm: 3.4 };
const FAST = 0.42; // share of the drift that is left at high speed: fast bends need little
const BITE = 2, SWING_BACK = 1.2, CATCH = 6; // after a drift: how fast the path comes round to the nose, and the nose back to the path; faster when caught
const SCRUB = 5; // what sliding costs, metres a second per second when fully sideways

const holdAt = (stage, car) => lerp(1, ICE, stage.iceAt(car.x, car.z, car.s, car.d)); // ice also weakens the engine and the brakes
const deepAt = (stage, car) => (stage.onLake(car.x, car.z) ? 0 : smooth(Math.abs(car.d), HALF_WIDTH - 0.2, HALF_WIDTH + 0.8));
// With the wheel fully turned, how fast the path of the car bends here, in radians a second.
export function turnLimit(stage, car) {
  const grip = lerp(GRIP.road, GRIP.deepSnow, deepAt(stage, car)) * holdAt(stage, car) * GRAVITY;
  return Math.min(Math.max(car.v, 1) / TIGHTEST, grip / Math.max(car.v, 4));
}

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
    steer: 0, // how far the wheel is turned, -1 to 1
    drift: 0, // how far into a drift, -1 (left) to 1 (right)
    st: 0, // angle of the front wheels, as they are drawn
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

// input = { throttle: 0..1, brake: 0..1, steer: -1..1, handbrake: 0 or 1, calm: 0..1 smaller drifts that end sooner }
export function stepCar(stage, car, input, dt) {
  const fx = Math.sin(car.h);
  const fz = -Math.cos(car.h);
  const rx = Math.cos(car.h);
  const rz = Math.sin(car.h);
  const forward = car.vx * fx + car.vz * fz;
  const sideways = car.vx * rx + car.vz * rz;
  const { d } = car, calm = input.calm ?? 0;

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

  car.steer += clamp(input.steer - car.steer, -8 * dt, 8 * dt);

  const push = Math.max(0, SPRING * (groundY - car.y) + DAMPER * (groundRise - car.vy) + GRAVITY);
  const touching = car.y < groundY + 0.13;
  let accelForward = 0;
  let accelSide = 0;
  car.hit = 0;

  if (touching && push > 0.5) {
    const deep = deepAt(stage, car), hold = holdAt(stage, car);
    const speed = Math.hypot(forward, sideways), slide = Math.atan2(sideways, Math.max(4, forward));
    const rolling = smooth(forward, 2, 6); // below walking pace it just follows its wheels

    // how far into a drift: it takes a turn that is held, or the handbrake, and ends when the wheel comes back
    const pull = input.handbrake ? smooth(Math.abs(car.steer), 0.12, 0.5) : smooth(Math.abs(car.steer), DRIFT_FROM, DRIFT_FULL);
    const wanted = Math.sign(car.steer) * pull * smooth(speed, 5, 11);
    const growing = wanted * car.drift >= 0 && Math.abs(wanted) > Math.abs(car.drift);
    const rate = growing ? (input.handbrake ? BUILD.handbrake : lerp(BUILD.wild, BUILD.calm, calm)) : lerp(RECOVER.wild, RECOVER.calm, calm);
    car.drift += clamp(wanted - car.drift, -rate * dt, rate * dt);
    const widest = (lerp(DRIFT.wild, DRIFT.calm, calm) + input.handbrake * DRIFT.handbrake) * lerp(1, FAST, smooth(speed, 16, 42))
      * (0.8 + 0.2 * input.throttle + 0.15 * input.brake); // gas and brakes swing it wider
    const slideTo = -car.drift * Math.abs(car.drift) * widest; // squared: it starts gently

    // the path bends with the wheel, and the nose turns with it and further in, to the angle of the drift
    const most = turnLimit(stage, car) * (1 + 0.25 * input.handbrake), steered = car.steer * most;
    const off = slide - slideTo, over = off * slide > 0; // over: sliding more than the drift asks for
    // then the tyres pull the path round to the nose, as hard as the grip allows, and the nose hardly moves back
    const caught = over ? smooth(car.steer * Math.sign(slide), 0.1, 0.6) : 0; // steering against the slide catches it
    const bend = over ? clamp(steered - clamp(off * BITE, -most, most) * (1 - caught), -1.15 * most, 1.15 * most) : steered;
    const spinning = smooth(Math.abs(slide), widest + 0.15, widest + 0.45); // knocked far round: then it does
    const turnTo = lerp((car.steer * forward) / TIGHTEST, steered * (over ? 1 - spinning : 1) + clamp(off, -1, 1) * (over ? Math.max(lerp(SWING_BACK, CATCH, caught), 9 * spinning) : 6), rolling);
    car.turnRate += (turnTo - car.turnRate) * Math.min(1, 10 * dt); // it has weight: it does not follow at once

    const drive = input.throttle * ENGINE * (1 - (Math.max(0, forward) / 70) ** 2) * (forward < 14 ? 0.8 : 1) * hold;
    const brakes = (input.brake * BRAKES + input.handbrake * HANDBRAKE) * hold;
    const along = drive - speed * 0.012 - deep * speed * DEEP_SNOW_DRAG - SCRUB * hold * Math.abs(Math.sin(slide)) - Math.min(speed / dt, brakes);
    const stop = clamp(forward / dt, -brakes, brakes);
    const uf = speed > 0.1 ? forward / speed : 1, us = speed > 0.1 ? sideways / speed : 0;
    accelForward = lerp(drive - stop - forward * (0.012 + deep * DEEP_SNOW_DRAG), along * uf - bend * speed * us, rolling);
    accelSide = lerp(clamp(-sideways * 10, -GRIP.road * GRAVITY * hold, GRIP.road * GRAVITY * hold), along * us + bend * speed * uf, rolling);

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
    car.drift *= 1 - 2 * dt;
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
    : Math.atan2((rearRight + frontRight - rearLeft - frontLeft) / 2, 2 * WHEEL_SIDE) + accelSide * 0.005;
  car.pitchRate += ((pitchTo - car.p) * 220 - car.pitchRate * 19 - car.hit * 6) * dt;
  car.p += car.pitchRate * dt;
  car.rollRate += ((rollTo - car.q) * 200 - car.rollRate * 17) * dt;
  car.q += car.rollRate * dt;

  car.v = Math.hypot(car.vx, car.vz);
  car.dist += forward * dt;
  car.sl = Math.atan2(sideways, Math.max(4, forward));
  // the front wheels turn with the steering, and point where the car is going while it slides
  car.st += (clamp(car.sl * 0.75 + car.steer * (0.07 + 2.2 / Math.max(car.v, 6)), -0.42, 0.42) - car.st) * Math.min(1, 14 * dt);

  while (car.gear < 5 && car.v > TOP_SPEED_IN_GEAR[car.gear] * 0.97) car.gear++;
  while (car.gear > 0 && car.v < TOP_SPEED_IN_GEAR[car.gear - 1] * 0.8) car.gear--;
  const rpm = clamp(car.v / TOP_SPEED_IN_GEAR[car.gear], 0.22, 1) + (flying ? 0.12 : 0) * input.throttle;
  car.rpm += (rpm - car.rpm) * Math.min(1, dt * 16);
  return car;
}
