// A stage: the road, the land around it, and what stands where. Everything else asks this object.
import { clamp, lerp, smooth } from './math.js';
import { fbm, noise } from './noise.js';
import { buildTrack } from './track.js';
import { placeRocks, plantTrees, solidThings } from './scenery.js';
import { country, createGrid, mapRoad, shapeLand, stripWidths } from './land.js';

export const HALF_WIDTH = 4.2; // half the width of the ploughed road
const GRAVITY = 9.81;
export const ICE = 0.62; // grip on ice, compared with packed snow
const SUN_TURN = 0.37, SUN_HEIGHT = (11 * Math.PI) / 180; // radians right of straight ahead, and above the horizon

// Averages a list over `reach` steps to both sides.
function soften(list, reach) {
  const total = new Float64Array(list.length + 1);
  for (let i = 0; i < list.length; i++) total[i + 1] = total[i] + list[i];
  return list.map((_, i) => {
    const a = Math.max(0, i - reach), b = Math.min(list.length, i + reach + 1);
    return (total[b] - total[a]) / (b - a);
  });
}

// The two pressed tyre tracks, with a crumbly ridge along each edge.
function ruts(d, s) {
  let y = 0;
  for (const middle of [-0.8, 0.8]) {
    const wander = 0.13 * Math.sin(s / 17 + middle * 3) + 0.05 * Math.sin(s / 4.3);
    const across = (d - middle - wander) / 0.17, a = Math.abs(across);
    if (a > 3) continue;
    y -= 0.052 * (1 - smooth(a, 0.75, 1.25));
    y += 0.034 * Math.exp(-(((a - 1.45) / 0.36) ** 2)) * (0.5 + noise(s * 3.1, middle * 9 + Math.sign(across) * 3));
  }
  return y;
}

function placeLake(track, piece, [from, to], seed) {
  const m = track.middle((from + to) / 2);
  const fx = Math.sin(m.h), fz = -Math.cos(m.h);
  const x = m.x - fz * piece.lake.side, z = m.z + fx * piece.lake.side; // side = metres to the right of the road
  const { along, across } = piece.lake; // from the middle to the shore
  return {
    x, z, y: 0, reach: Math.max(along, across) + 26,
    // metres inside the shore, negative on land
    inside(px, pz) {
      const dx = px - x, dz = pz - z;
      const r = Math.hypot((dx * fx + dz * fz) / along, (-dx * fz + dz * fx) / across);
      const edge = (1 - r) * Math.min(along, across);
      return edge < -60 ? edge : edge + 20 * (fbm(px * 0.035 + seed, -pz * 0.035, 3) - 0.5) * smooth(edge, -60, -20);
    },
  };
}

// How fast each metre can be driven: the corners set the speed, and braking has to start in time.
function speedLimits(track, gripAt) {
  const CORNER = 1.15 * GRAVITY, BRAKING = 6.5, FASTEST = 62;
  const limit = Float32Array.from(track.K, (k, s) => Math.min(FASTEST, Math.sqrt((CORNER * gripAt(s)) / Math.max(Math.abs(k), 1e-5))));
  for (let i = track.length; i >= track.length - 25; i--) limit[i] = 0; // the road ends
  for (let i = track.length - 1; i >= 0; i--) limit[i] = Math.min(limit[i], Math.sqrt(limit[i + 1] ** 2 + 2 * BRAKING * gripAt(i)));
  return limit;
}

// Raise this when the car or the scenery changes so much that old best times are no longer fair.
const EDITION = 4;

// A short code that changes when the stage or the edition does, so old runs do not count on a new road.
function signatureOf(description) {
  let code = EDITION;
  for (const c of JSON.stringify(description)) code = (Math.imul(code, 31) + c.charCodeAt(0)) | 0;
  return (code >>> 0).toString(36);
}

export function createStage(description) {
  const { id, name, seed = 1, heading = 0, pieces, start = 60, finishBeforeEnd = 200 } = description;
  const track = buildTrack(pieces, heading);

  // zones: { dark: [[from, to], ...], ... } from the names written on the pieces
  const zones = {};
  const crests = [];
  let lake = null;
  pieces.forEach((piece, i) => {
    const [from, to] = track.pieces[i];
    for (const z of [piece.zone ?? []].flat()) {
      const list = (zones[z] ??= []), last = list.at(-1);
      if (last && last[1] === from) last[1] = to;
      else list.push([from, to]);
    }
    if (piece.crest) crests.push(from + (to - from) * piece.crest);
    if (piece.lake) lake = placeLake(track, piece, [from, to], seed);
  });
  // 1 inside a zone, 0 outside, with a soft edge
  const zone = (zoneName, s, edge = 14) => {
    let most = 0;
    for (const [from, to] of zones[zoneName] ?? []) most = Math.max(most, smooth(s, from - edge, from + edge) * (1 - smooth(s, to - edge, to + edge)));
    return most;
  };

  // The height of the road: the country it runs through, ironed out, with bumps and crests.
  const nearCrest = (s) => crests.reduce((most, c) => Math.max(most, smooth(s, c - 150, c - 50) * (1 - smooth(s, c + 60, c + 150))), 0);
  let Y = Float64Array.from(track.X, (x, i) => country(x, track.Z[i], seed));
  Y = soften(soften(Y, 35), 35);
  Y = Y.map((y, s) => {
    const calm = 1 - 0.75 * nearCrest(s);
    y += (0.8 * Math.sin(s / 41 + 1.2) + 0.7 * Math.sin(s / 27)) * calm;
    for (const c of crests) y += Math.exp(-(((s - c) / 13) ** 2));
    return y;
  });
  let nearLake = () => 0;
  if (lake) {
    let from = Infinity, to = -Infinity;
    for (let i = 0; i <= track.length; i++) if (lake.inside(track.X[i], track.Z[i]) > -6) { from = Math.min(from, i); to = Math.max(to, i); }
    Object.assign(lake, { from, to });
    lake.y = Y.slice(from, to).reduce((a, b) => Math.min(a, b)) - 0.8;
    nearLake = (s) => smooth(s, from - 105, from - 6) * (1 - smooth(s, to + 6, to + 90));
    Y = Y.map((y, s) => lerp(y, lake.y + 0.04, nearLake(s)));
  }
  // between metres, on a smooth curve through the four points around
  const roadY = (s) => {
    const i = clamp(Math.floor(s), 0, track.length - 1), u = clamp(s - i);
    const a = Y[Math.max(0, i - 1)], b = Y[i], c = Y[i + 1], d = Y[Math.min(track.length, i + 2)];
    return b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)));
  };

  const grid = createGrid(track);
  const map = mapRoad(track, grid);
  const [stripRight, stripLeft] = stripWidths(track, grid, map);
  const stripWidth = (s, side) => {
    const list = side > 0 ? stripRight : stripLeft, i = clamp(Math.floor(s), 0, track.length - 1);
    return lerp(list[i], list[i + 1], clamp(s - i));
  };
  const land = shapeLand({ track, grid, map, roadY, seed, lake });

  const intoLake = (y, x, z) => {
    const inside = lake ? lake.inside(x, z) : -Infinity;
    return inside > -12 ? lerp(y, lake.y - 1.6, smooth(inside, -4, 9)) : y;
  };

  // The shape of the road and its banks, blending into the land at the edge of the strip.
  function nearRoad(x, z, s, d, flat) {
    const a = Math.abs(d), side = d > 0 ? 1 : 2;
    const width = stripWidth(s, d);
    const far = flat ? land.plainAt : land.heightAt;
    if (a >= width) return far(x, z);
    const wall = zone('banks', s, 12);
    const crown = -0.03 * (Math.min(a, 2 * HALF_WIDTH) / HALF_WIDTH) ** 2;
    const up = smooth(a, HALF_WIDTH - 0.15, HALF_WIDTH + 0.85 + 0.5 * wall); // climbing onto the bank
    const down = smooth(a, HALF_WIDTH + 0.9 + 1.2 * wall, HALF_WIDTH + 3.4 + 2 * wall); // and off its back
    let y = roadY(s) + crown;
    if (flat) y += (0.62 + 0.75 * wall) * up - (0.18 + 0.5 * wall) * down;
    else {
      if (up > 0) {
        const lump = fbm(s * 0.55 + side * 40, a * 1.1, 4), clod = fbm(s * 2.4, d * 2.4 + 9, 3);
        const high = wall ? wall * (0.78 + 1.1 * (fbm(s * 0.21 + side * 17, a * 0.45, 3) - 0.45)) : 0;
        const rough = 1 + 0.7 * (1 - 0.6 * wall) * (clod - 0.5) * (1 - down);
        y += (0.4 + 0.65 * (1 - 0.7 * wall) * (lump - 0.32) + high) * up * rough * (1 - 0.55 * nearLake(s));
        y += 0.1 * (clod - 0.5) * up * (1 - 0.7 * down) - (0.1 + 0.5 * wall) * down;
        y += 0.34 * (fbm(x * 0.33 - z * 0.07, -z * 0.21, 3) - 0.5) * down;
      }
      if (up < 1) y += (1 - up) * (0.03 * (fbm(s * 1.1, d * 1.7, 3) - 0.5) + ruts(d, s));
    }
    y = intoLake(y, x, z);
    const blend = smooth(a, HALF_WIDTH + 2, width - 2.5);
    return blend > 0 ? lerp(y, far(x, z), blend) : y;
  }

  // Heights. (s, d) must be the place of (x, z) relative to the road.
  const ground = (x, z, s, d) => nearRoad(x, z, s, d, false);
  const surface = (x, z, s, d) => { // what a wheel stands on
    const y = ground(x, z, s, d);
    return lake && y < lake.y && lake.inside(x, z) > -10 ? lake.y : y;
  };

  // The closest part of the road to any point, without a guess.
  const locate = (x, z) => {
    const c = clamp(Math.round((x - grid.x0) / 2), 0, grid.cols - 1), r = clamp(Math.round((z - grid.z0) / 2), 0, grid.rows - 1);
    return track.locate(x, z, map.S[r * grid.cols + c]);
  };

  // 1 on ice: the lake, far enough from the shore to have it under all wheels, and icy stretches of road
  const iceAt = (x, z, s, d) => {
    if (lake && lake.inside(x, z) > 3) return 1;
    return Math.abs(d) < HALF_WIDTH + 1 ? zone('ice', s, 12) : 0;
  };
  const limits = speedLimits(track, (s) => lerp(1, ICE, iceAt(track.X[s], track.Z[s], s, 0)));
  const finish = track.length - finishBeforeEnd;
  const sun = { x: Math.sin(SUN_TURN) * Math.cos(SUN_HEIGHT), y: Math.sin(SUN_HEIGHT), z: -Math.cos(SUN_TURN) * Math.cos(SUN_HEIGHT) };

  const stage = {
    id, name, track, zones, zone, crests, lake, grid, map, land, roadY, stripWidth, ground, surface, locate,
    flatGround: (x, z, s, d) => nearRoad(x, z, s, d, true),
    start, finish, sun, sunTurn: SUN_TURN, iceAt,
    checkpoints: [0.25, 0.5, 0.75].map((k) => Math.round(lerp(start, finish, k))),
    signature: signatureOf(description),
    speedLimit: (s) => limits[clamp(Math.round(s), 0, track.length)],
    onLake: (x, z) => !!lake && lake.inside(x, z) > 3,
  };
  stage.trees = plantTrees(stage);
  stage.rocks = placeRocks(stage);
  stage.solidNear = solidThings(stage.trees.near, stage.rocks);
  return stage;
}
