// Repeatable randomness. Nothing in core uses Math.random, so the same stage and the same run come out the same every time.
import { lerp } from './math.js';

// A fixed random number (0..1) for any number.
export const hash = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

// A generator that gives the same sequence for the same seed.
export const seededRandom = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const gridValue = (x, y) => {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};

// Smooth value noise, 0..1.
export const noise = (x, y) => {
  const i = Math.floor(x);
  const j = Math.floor(y);
  let u = x - i;
  let v = y - j;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  return lerp(
    lerp(gridValue(i, j), gridValue(i + 1, j), u),
    lerp(gridValue(i, j + 1), gridValue(i + 1, j + 1), u),
    v,
  );
};

// Several layers of noise, each finer, weaker and turned a little. 0..1.
export const fbm = (x, y, octaves = 5, gain = 0.5) => {
  let weight = 0.5;
  let sum = 0;
  let total = 0;
  for (let i = 0; i < octaves; i++) {
    sum += weight * noise(x, y);
    total += weight;
    weight *= gain;
    const turned = x * 1.6 - y * 1.2;
    y = x * 1.2 + y * 1.6 + 7.3;
    x = turned + 3.1;
  }
  return sum / total;
};
