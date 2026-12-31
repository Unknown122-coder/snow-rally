import { expect, test } from 'vitest';
import { fbm, noise, seededRandom } from '../../src/core/noise.js';

test('noise stays between 0 and 1 and repeats', () => {
  for (let i = 0; i < 2000; i++) {
    const x = i * 0.37 - 300;
    expect(noise(x, i)).toBe(noise(x, i));
    expect(fbm(x, i * 0.1)).toBeGreaterThanOrEqual(0);
    expect(fbm(x, i * 0.1)).toBeLessThanOrEqual(1);
  }
  const a = seededRandom(5), b = seededRandom(5);
  expect([a(), a(), a()]).toEqual([b(), b(), b()]);
});
