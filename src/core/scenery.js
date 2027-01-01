// Where the trees and rocks stand, and which of them a car can hit. Drawing and driving use the same lists.
import { clamp, lerp, smooth } from './math.js';
import { fbm, seededRandom } from './noise.js';

export const ROCK_SHAPES = 4;
export const TREES = [[11, 0.25], [15.5, 0.185], [7.5, 0.29], [13, 0.225], [17, 0.165], [9, 0.215]].map(([height, slim]) => ({ height, slim }));
const NEAR_WIDTH = 62; // metres from the road; beyond that a tree is always a picture

// Metres from the middle of the road that stay free of anything solid: more on the outside of a corner and just after it.
const CLEAR = 7, RUN_OFF = 5;
function clearWidths(track) {
  const widths = [1, -1].map((side) => {
    const list = Float32Array.from(track.K, (k) => RUN_OFF * smooth(-side * k, 0.004, 0.02));
    for (let i = 1; i < list.length; i++) list[i] = Math.max(list[i], list[i - 1] - RUN_OFF / 45); // the 45 m after it
    return list;
  });
  return (s, d) => CLEAR + widths[d > 0 ? 0 : 1][Math.round(s)];
}

// Where every tree stands. Returns { near, far }, two lists of trees.
export function plantTrees(stage) {
  const { track, lake, zone, sun } = stage;
  const random = seededRandom(4242), near = [], far = [], clear = clearWidths(track);
  const stand = (s, d) => { // null if this spot belongs to another part of the road
    const p = track.point(s, d), at = stage.locate(p.x, p.z);
    if (Math.abs(at.d) < Math.abs(d) - 1) return null;
    return { x: p.x, y: stage.ground(p.x, p.z, at.s, at.d), z: p.z };
  };
  const onLake = (d, s, room) => { const p = track.point(s, d); return !!lake && lake.inside(p.x, p.z) > -room; };
  const sunSide = (s) => { const h = track.heading(s); return Math.cos(h) * sun.x + Math.sin(h) * sun.z > 0 ? 1 : -1; };

  for (let i = 0; i < 71 * track.length; i++) {
    const s = random() * track.length;
    const side = random() < 0.5 ? -1 : 1;
    const sunny = side === sunSide(s);
    const avenue = zone('avenue', s, 10);
    const thick = Math.max(zone('pines', s), zone('dark', s, 20), zone('avenue', s) * (sunny ? 0 : 0.6));
    const bare = Math.max(
      zone('view', s, 20), zone('open', s, 20) * 0.6, zone('banks', s, 16) * (sunny ? 1 : 0.5),
      sunny ? avenue : 0, zone('last', s, 24) * 0.72);
    const a = 5.7 - thick + random() ** 1.7 * 250; // metres from the middle of the road
    const chance = random();
    const kind = Math.floor(random() * 6);
    const scale = 0.62 + 0.72 * random();
    const turn = random();
    const tall = random();
    if (chance > (a < 60 ? 0.38 : 0.75)) continue; // could never stand, whatever the place

    if (a < clear(s, side)) continue;
    const spot = track.point(s, side * a);
    let density = smooth(fbm(spot.x * 0.022 + 9, -spot.z * 0.022, 3), 0.4, 0.56) * smooth(a, 5.2, 12) + smooth(a, 40, 90) * 0.6;
    density = lerp(density, 1, thick * (1 - smooth(a, 40, 70)));
    const clearing = sunny ? smooth(a, 45 + 60 * avenue, 110 + 60 * avenue) : smooth(a, 45, 110);
    density *= 1 - bare * (1 - clearing);
    density *= clamp(1 - side * a * track.K[Math.floor(s)]); // less room on the inside of a corner
    if (chance > density * (a < 60 ? 0.22 + 0.16 * thick : 0.75)) continue;
    if (a < 3.9 + TREES[kind].height * TREES[kind].slim * scale * 0.92) continue; // branches stay off the road
    if (onLake(side * a, s, 7)) continue;
    const position = stand(s, side * a);
    if (!position) continue;
    if (a < NEAR_WIDTH) near.push({ position, scale, turn: turn * 6.28, tall, kind });
    else far.push({ position, scale: scale * (0.9 + 0.3 * turn), tall, kind });
  }

  // a loose row on the sun side, for long shadows across the road
  for (const [from, to] of stage.zones.avenue ?? []) {
    for (let s = Math.max(0, from - 8), i = 0; s < to; s += 8 + 7 * random(), i++) {
      const kind = [1, 4, 3][i % 3];
      const scale = 0.62 + 0.3 * random();
      const d = sunSide(s) * (Math.max(clear(s, sunSide(s)), 5.2) + TREES[kind].height * TREES[kind].slim * scale * 0.6 + 2.4 * random());
      const position = onLake(d, s, 3) ? null : stand(s, d);
      if (position) near.push({ position, scale, turn: random() * 6.28, tall: random(), kind });
    }
  }
  return { near, far };
}

// Returns one list of rocks for each shape of boulder.
export function placeRocks(stage) {
  const { track, lake } = stage;
  const random = seededRandom(777), clear = clearWidths(track);
  const byShape = Array.from({ length: ROCK_SHAPES }, () => []);
  const put = (i, s, d, size) => {
    const turn = random(), p = track.point(s, d), at = stage.locate(p.x, p.z);
    if (lake && lake.inside(p.x, p.z) > -3) return;
    if (Math.abs(at.d) < clear(at.s, at.d) + size * 0.85) return;
    if (Math.abs(at.d) < Math.abs(d) - 0.5) return; // too close to another part of the road
    byShape[i % ROCK_SHAPES].push({ x: p.x, y: stage.ground(p.x, p.z, at.s, at.d) + size * 0.12, z: p.z, size, turn });
  };
  const side = () => (random() < 0.5 ? -1 : 1);
  for (let i = 0; i < 0.35 * track.length; i++) {
    const s = random() * track.length, a = 4.9 + random() ** 2 * 40;
    put(i, s, side() * a, 0.35 + 1.7 * random() ** 3 * smooth(a, 5, 9) + 0.25);
  }
  for (const [from, to] of stage.zones.rocks ?? []) {
    for (let i = 0; i < 1.2 * (to - from); i++) {
      const s = from + random() * (to - from), a = 5.2 + random() ** 1.5 * 16;
      put(i, s, side() * a, (0.35 + 1.7 * random() ** 3 * smooth(a, 5, 9) + 0.25) * 1.5);
    }
  }
  return byShape;
}

// Everything solid, as upright posts: { x, z, radius, top }. Call it with a place to get the ones a car there could touch.
const CELL = 8, CAR_REACH = 2.5;
export function solidThings(trees, rocks) {
  const cells = new Map(), nothing = [];
  const key = (column, row) => column * 100003 + row;
  const add = (post) => {
    const reach = post.radius + CAR_REACH;
    for (let i = Math.floor((post.x - reach) / CELL); i <= Math.floor((post.x + reach) / CELL); i++) {
      for (let j = Math.floor((post.z - reach) / CELL); j <= Math.floor((post.z + reach) / CELL); j++) {
        const k = key(i, j);
        if (cells.has(k)) cells.get(k).push(post);
        else cells.set(k, [post]);
      }
    }
  };
  for (const { position: p, kind, scale } of trees) add({ x: p.x, z: p.z, radius: 0.016 * TREES[kind].height * scale + 0.06, top: Infinity });
  for (const { x, y, z, size } of rocks.flat()) add({ x, z, radius: size * 0.85, top: y + size * 0.6 });
  return (x, z) => cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? nothing;
}
