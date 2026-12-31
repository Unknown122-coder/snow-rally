// The chase camera. It follows where the car has been, so it lags behind like a real one.
import { smooth } from '../core/math.js';
import { noise } from '../core/noise.js';
import { roadX } from '../core/road.js';
import { surface } from '../core/height.js';

const BACK = 8.2, UP = 2.7, AHEAD = 9, AIM = 0.25, FOV = 50;
const MOMENTS = 12, SPACING = 0.035; // looks at the last 0.4 seconds

export function chaseCamera(poseAt, time) {
  let hx = 0, hz = 0, y = 0;
  for (let i = 0; i < MOMENTS; i++) {
    const p = poseAt(0, time - i * SPACING);
    const heading = p.h + p.sl * 0.8;
    hx += Math.sin(heading);
    hz -= Math.cos(heading);
    y += p.gy / MOMENTS;
  }
  const length = Math.hypot(hx, hz);
  hx /= length;
  hz /= length;

  const car = poseAt(0, time);
  const rush = smooth(car.v, 48, 62); // at high speed it pulls back, opens up and shakes more
  const back = BACK + 0.5 * rush;
  const x = car.x - hx * back, z = car.z - hz * back;
  const groundY = surface(x - roadX(-z), -z);
  const shake = (0.006 + 0.012 * rush) * (car.air > 0.05 ? 0.3 : 1);
  const shakeX = (noise(time * 9, 3) - 0.5) * shake, shakeY = (noise(time * 11, 8) - 0.5) * shake;
  return {
    eye: [x, Math.max(y * 0.65 + groundY * 0.35 + UP, groundY + 0.9), z],
    target: [car.x + hx * AHEAD + shakeX * 25, y * 0.7 + car.y * 0.3 + AIM + shakeY * 25, car.z + hz * AHEAD],
    fov: FOV + 5 * rush,
    roll: -car.q * 0.25 - car.st * 0.1,
  };
}
