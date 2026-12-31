// A simple driver: looks ahead, steers there, holds a speed. It drives the rivals and helps the player steer.
import { clamp } from './math.js';
import { roadX } from './road.js';
import { steeringLimit } from './physics.js';

// lane = metres right of the middle to aim for, speed = metres a second to hold
export function pilot(car, lane, speed) {
  if (car.air > 0.04) return { steer: clamp(-car.sl * 1.5, -1, 1), throttle: 0.7, brake: 0, handbrake: 0 };

  const s = -car.z;
  const ahead = 9 + 0.36 * car.v;
  const targetX = lane + roadX(s + ahead);
  const dx = targetX - car.x;
  const dz = -(s + ahead) - car.z;
  const curve = (2 * Math.sin(Math.atan2(dx, -dz) - car.h - car.sl)) / Math.hypot(dx, dz);

  const offLane = Math.max(0, Math.abs(lane - (car.x - roadX(s))) - 1.6);
  const target = speed - Math.min(9, offLane * 5);
  const catchSlide = Math.abs(car.sl) > 0.14 ? car.sl * 0.6 : 0;
  const steer = curve * 2.5 * 1.3 + (curve * car.v - car.turnRate) * 0.12 + catchSlide;

  return {
    steer: clamp(steer / steeringLimit(car.v), -1, 1),
    throttle: clamp((target - car.v) * 0.55 + 0.42),
    brake: clamp((car.v - target - 2.5) * 0.25),
    handbrake: 0,
  };
}
