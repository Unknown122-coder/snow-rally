export const clamp = (x, low = 0, high = 1) => Math.min(high, Math.max(low, x));
export const lerp = (a, b, k) => a + (b - a) * k;

// 0 below a, 1 above b, an S-curve in between.
export const smooth = (x, a, b) => {
  const k = clamp((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};
