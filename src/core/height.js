// The height of the ground anywhere: road, banks, fields and hills.
import { lerp, smooth } from './math.js';
import { fbm, noise } from './noise.js';
import { HALF_WIDTH, LAKE, ZONES, insideLake, nearLake, roadX, roadY, zone } from './road.js';

// The two pressed tyre tracks, with a crumbly ridge along each edge.
function ruts(d, s) {
  let y = 0;
  for (const middle of [-0.8, 0.8]) {
    const wander = 0.13 * Math.sin(s / 17 + middle * 3) + 0.05 * Math.sin(s / 4.3);
    const across = (d - middle - wander) / 0.17;
    const a = Math.abs(across);
    if (a > 3) continue;
    const ridge = Math.exp(-(((a - 1.45) / 0.36) ** 2));
    y -= 0.052 * (1 - smooth(a, 0.75, 1.25));
    y += 0.034 * ridge * (0.5 + noise(s * 3.1, middle * 9 + Math.sign(across) * 3));
  }
  return y;
}

// The parts that both the smooth and the noisy ground share.
function profile(d, s) {
  const a = Math.abs(d);
  const side = d > 0 ? 1 : 2;
  const lake = nearLake(s);
  const wall = zone(s, ZONES.banks, 12); // the stretch with high snow banks
  const roll = 0.75 + 0.5 * Math.sin(s / 130 + side * 2);
  return {
    a,
    side,
    lake,
    wall,
    crown: -0.03 * (a / HALF_WIDTH) ** 2,
    up: smooth(a, HALF_WIDTH - 0.15, HALF_WIDTH + 0.85 + 0.5 * wall), // climbing onto the bank
    down: smooth(a, HALF_WIDTH + 0.9 + 1.2 * wall, HALF_WIDTH + 3.4 + 2 * wall), // and off its back
    hill:
      Math.max(0, a - 11) ** 1.12 * 0.085 * roll * smooth(a, 9, 40) * (1 - 0.8 * lake * (1 - smooth(a, 130, 260))),
  };
}

function lowerForLake(y, d, s, lake) {
  if (lake <= 0) return y;
  const inside = insideLake(d, s);
  return inside > -12 ? lerp(y, LAKE.y - 1.6, smooth(inside, -4, 9)) : y;
}

// The ground without any noise. Only used when the "Procedural noise" switch is off.
export function flatGround(d, s) {
  const { lake, wall, crown, up, down, hill } = profile(d, s);
  const y = roadY(s) + crown + (0.62 + 0.75 * wall) * up - (0.18 + 0.5 * wall) * down + hill;
  return lowerForLake(y, d, s, lake);
}

export function ground(d, s) {
  const { a, side, lake, wall, crown, up, down, hill } = profile(d, s);
  const x = d + roadX(s);

  const lump = fbm(s * 0.55 + side * 40, a * 1.1, 4);
  const clod = fbm(s * 2.4, d * 2.4 + 9, 3);
  const wallHeight = wall * (0.78 + 1.1 * (fbm(s * 0.21 + side * 17, a * 0.45, 3) - 0.45));
  const bank =
    (0.4 + 0.65 * (1 - 0.7 * wall) * (lump - 0.32) + wallHeight) *
      up *
      (1 + 0.7 * (1 - 0.6 * wall) * (clod - 0.5) * (1 - down)) *
      (1 - 0.55 * lake) +
    0.1 * (clod - 0.5) * up * (1 - 0.7 * down);

  const drifts = 1.9 * (fbm(x * 0.055 + 5, s * 0.055, 4) - 0.45) * smooth(a, HALF_WIDTH + 1, 14);
  const ripples = 0.34 * (fbm(x * 0.33 + s * 0.07, s * 0.21, 3) - 0.5) * down * (1 - 0.7 * smooth(a, 7.5, 14));
  const swells = 5 * (fbm(x * 0.012, s * 0.012 + 3, 3) - 0.5) * smooth(a, 20, 70) * (1 - lake);

  let y = roadY(s) + crown + bank - (0.1 + 0.5 * wall) * down + drifts + ripples + swells + hill;
  if (up < 1) y += (1 - up) * (0.03 * (fbm(s * 1.1, d * 1.7, 3) - 0.5) + ruts(d, s));
  return lowerForLake(y, d, s, lake);
}

// What a wheel stands on: the ground, or the ice where there is lake.
export function surface(d, s) {
  const y = ground(d, s);
  const onIce = s > LAKE.from - 30 && s < LAKE.to + 30 && insideLake(d, s) > -2;
  return onIce ? Math.max(y, LAKE.y) : y;
}
