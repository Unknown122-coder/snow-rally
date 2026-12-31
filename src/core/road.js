// The kit's road. It runs towards -z, and s (metres along it) is simply -z.
// Milestone 2 replaces this file with a road that can really turn.
//   s = metres along the road, d = metres right of its middle
import { lerp, smooth } from './math.js';
import { fbm } from './noise.js';

export const LENGTH = 2900; // metres of ground that are built
export const HALF_WIDTH = 3.0; // half the width of the ploughed road

// What stands where, as [from, to] in metres. The kit derived these from the timing of its film.
export const ZONES = {
  crest: [91.14999999999995, 2128.391029726905], // the two jumps
  open: [380.20000000000675, 530.6000000000155],
  rocks: [540.000000000016, 666.9000000000234],
  ice: [662.2000000000231, 812.6000000000319],
  pines: [737.4000000000275, 916.0000000000379],
  view: [953.60000000004, 1085.2000000000476],
  avenue: [1089.9000000000478, 1230.874482004053],
  lake: [1233.218782525053, 1387.4469302760558],
  banks: [1389.7050474610558, 1542.300080268277],
  dark: [1576.7518575277522, 1792.5024276286408],
  last: [1822.4792797852112, 9e9],
};

// 1 inside a zone, 0 outside, with a soft edge.
export const zone = (s, [from, to], edge = 14) =>
  smooth(s, from - edge, from + edge) * (1 - smooth(s, to - edge, to + edge));

const [CREST_1, CREST_2] = ZONES.crest;

// The road is straight where cars fly.
const nearJump = (s) => Math.max(...ZONES.crest.map((c) => zone(s, [c - 110, c + 210], 110)));

const BEND = (CREST_2 - CREST_1) / (6 * Math.PI);

// How far the middle of the road is to the side, at s.
export const roadX = (s) => {
  const after = s > CREST_2;
  const big = after ? (29 / BEND) * (s - CREST_2) : 29 * Math.sin((s - CREST_1) / BEND);
  return big + (after ? 2.2 : 5) * Math.sin(s / 47) * (1 - nearJump(s));
};

const heightWithoutLake = (s) => {
  let y = 1.6 * Math.sin(s / 61 + 1.2) * (1 - 0.7 * nearJump(s));
  y += 1.1 * Math.sin(s / 29) * smooth(s, 170, 260) * (1 - 0.8 * smooth(s, ZONES.last[0] - 60, ZONES.last[0]));
  y += s * 0.006;
  for (const c of ZONES.crest) y += Math.exp(-(((s - c) / 13) ** 2));
  return y;
};

export const LAKE = {
  from: ZONES.lake[0],
  to: ZONES.lake[1],
  y: heightWithoutLake((ZONES.lake[0] + ZONES.lake[1]) / 2) - 3.2,
};

// 1 at the lake, easing to 0 where the road has climbed away from it.
export const nearLake = (s) =>
  smooth(s, LAKE.from - 105, LAKE.from - 6) * (1 - smooth(s, LAKE.to + 6, LAKE.to + 90));

// Height of the middle of the road.
export const roadY = (s) => lerp(heightWithoutLake(s), LAKE.y + 0.04, nearLake(s));

// Metres inside the shore of the lake; negative on land.
export function insideLake(d, s) {
  const edge = Math.min(s - LAKE.from, LAKE.to - s, (d + 185) * 0.8, (120 - d) * 0.8);
  if (edge < -26) return edge;
  return edge + 20 * (fbm((d + roadX(s)) * 0.035, s * 0.035, 3) - 0.5);
}
