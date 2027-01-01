// A simple driver: looks ahead, steers there, slows down for corners. It drives the demo and helps the player steer.
import { clamp } from './math.js';
import { turnLimit } from './physics.js';

const NOSE = 0.15; // in a drift it steers by where the car is going, and a little by where it points

// lane = metres right of the middle to aim for, speed = the most it will drive, in metres a second
// pace = share of the speed a corner allows
export function pilot(stage, car, lane, speed, pace = 1) {
  if (car.air > 0.04) return { steer: clamp(-car.sl * 1.5, -1, 1), throttle: 0.7, brake: 0, handbrake: 0 };

  const { track } = stage;
  const ahead = 5 + 0.4 * car.v;
  const aim = track.point(Math.min(car.s + ahead, track.length), lane);
  const dx = aim.x - car.x, dz = aim.z - car.z;
  const curve = (2 * Math.sin(Math.atan2(dx, -dz) - car.h - car.sl * NOSE)) / Math.max(3, Math.hypot(dx, dz));

  const offLane = Math.max(0, Math.abs(lane - car.d) - 1.6);
  const target = Math.min(speed, pace * stage.speedLimit(car.s + 0.12 * car.v)) - Math.min(9, offLane * 5);
  return {
    steer: clamp((curve * 1.15 * car.v) / turnLimit(stage, car), -1, 1),
    throttle: clamp((target - car.v) * 0.55 + 0.42),
    brake: clamp((car.v - target - 0.8) * 0.4),
    handbrake: 0,
  };
}
