// The land around the road, on a grid with a point every 2 m:
// for every point its place relative to the road, and the height of the fields and hills.
import { clamp, lerp, smooth } from './math.js';
import { fbm } from './noise.js';

export const CELL = 2; // metres between grid points
export const TILE = 128; // metres; the grid is a whole number of tiles
export const MARGIN = 300; // metres of land beyond the road

export function createGrid(track) {
  const low = (list) => Math.floor((list.reduce((a, b) => Math.min(a, b)) - MARGIN) / TILE) * TILE;
  const high = (list) => Math.ceil((list.reduce((a, b) => Math.max(a, b)) + MARGIN) / TILE) * TILE;
  const x0 = low(track.X), z0 = low(track.Z), x1 = high(track.X), z1 = high(track.Z);
  const cols = (x1 - x0) / CELL + 1, rows = (z1 - z0) / CELL + 1;
  return { x0, z0, x1, z1, cols, rows, xAt: (c) => x0 + c * CELL, zAt: (r) => z0 + r * CELL };
}

// The nearest part of the road for every grid point. Each point asks its neighbours what is nearest to them, in two sweeps.
export function mapRoad(track, grid) {
  const { cols, rows, x0, z0 } = grid;
  const nearest = new Int32Array(cols * rows).fill(-1);
  const distance = new Float64Array(cols * rows).fill(Infinity);
  const offer = (c, r, i) => {
    if (i < 0) return;
    const k = r * cols + c;
    const away = (track.X[i] - x0 - c * CELL) ** 2 + (track.Z[i] - z0 - r * CELL) ** 2;
    if (away < distance[k]) { distance[k] = away; nearest[k] = i; }
  };
  for (let i = 0; i <= track.length; i++) {
    const c = Math.floor((track.X[i] - x0) / CELL), r = Math.floor((track.Z[i] - z0) / CELL);
    offer(c, r, i); offer(c + 1, r, i); offer(c, r + 1, i); offer(c + 1, r + 1, i);
  }
  const ask = (c, r, dc, dr) => {
    const c2 = c + dc, r2 = r + dr;
    if (c2 >= 0 && c2 < cols && r2 >= 0 && r2 < rows) offer(c, r, nearest[r2 * cols + c2]);
  };
  for (let sweep = 0; sweep < 2; sweep++) {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) { ask(c, r, -1, 0); ask(c, r, 0, -1); ask(c, r, -1, -1); ask(c, r, 1, -1); }
      for (let c = cols - 1; c >= 0; c--) ask(c, r, 1, 0);
    }
    for (let r = rows - 1; r >= 0; r--) {
      for (let c = cols - 1; c >= 0; c--) { ask(c, r, 1, 0); ask(c, r, 0, 1); ask(c, r, 1, 1); ask(c, r, -1, 1); }
      for (let c = 0; c < cols; c++) ask(c, r, -1, 0);
    }
  }
  const S = new Float32Array(cols * rows), D = new Float32Array(cols * rows);
  for (let r = 0, k = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++, k++) {
      const at = track.locate(grid.xAt(c), grid.zAt(r), nearest[k]);
      S[k] = at.s;
      D[k] = at.d;
    }
  }
  return { S, D };
}

// How far the detailed strip along the road can reach to each side before another part of the road is closer.
export const STRIP = 14.4;
export function stripWidths(track, grid, map) {
  const widths = [1, -1].map((side) => {
    const free = new Float32Array(track.length + 1);
    for (let i = 0; i <= track.length; i++) {
      let reach = STRIP;
      for (let a = 6; a <= STRIP / 0.85; a += 0.4) {
        const p = track.point(i, side * a);
        const c = Math.round((p.x - grid.x0) / CELL), r = Math.round((p.z - grid.z0) / CELL);
        const other = track.locate(p.x, p.z, map.S[r * grid.cols + c]);
        if (Math.abs(other.d) < a - 0.15) { reach = Math.min(STRIP, a * 0.85); break; }
      }
      free[i] = reach;
    }
    return free;
  });
  // narrow early and gently
  const REACH = 8;
  return widths.map((free) => {
    const window = (list, f) => list.map((_, i) => f(list.subarray(Math.max(0, i - REACH), Math.min(list.length, i + REACH + 1))));
    const tight = window(free, (part) => part.reduce((a, b) => Math.min(a, b)));
    return window(tight, (part) => part.reduce((a, b) => a + b, 0) / part.length);
  });
}

// Averages a grid over `reach` cells to every side.
export function blur(list, cols, rows, reach) {
  const pass = (count, length, start, step) => {
    const line = new Float64Array(length + 1);
    for (let n = 0; n < count; n++) {
      const first = start(n);
      for (let i = 0; i < length; i++) line[i + 1] = line[i] + list[first + i * step];
      for (let i = 0; i < length; i++) {
        const a = Math.max(0, i - reach), b = Math.min(length, i + reach + 1);
        list[first + i * step] = (line[b] - line[a]) / (b - a);
      }
    }
  };
  pass(rows, cols, (r) => r * cols, 1);
  pass(cols, rows, (c) => c, cols);
}

// Rolling country, before there is a road in it.
export const country = (x, z, seed) => 34 * (fbm(x * 0.0032 + seed, z * 0.0032 - seed, 3) - 0.5);

// The height of the land: like the road next to the road, like the open country far from it, always smooth.
// lakeShore(x, z) = metres outside the shore (negative on the lake), or Infinity
export function shapeLand({ track, grid, map, roadY, seed, lake }) {
  const { cols, rows } = grid;
  const weight = new Float32Array(cols * rows), sum = new Float32Array(cols * rows);
  const REACH = 48, cells = Math.ceil(REACH / CELL);
  for (let i = 0; i <= track.length; i += 2) {
    const c0 = Math.round((track.X[i] - grid.x0) / CELL), r0 = Math.round((track.Z[i] - grid.z0) / CELL), y = roadY(i);
    for (let r = r0 - cells; r <= r0 + cells; r++) {
      for (let c = c0 - cells; c <= c0 + cells; c++) {
        const away = (grid.xAt(c) - track.X[i]) ** 2 + (grid.zAt(r) - track.Z[i]) ** 2;
        if (away >= REACH * REACH) continue;
        const w = (1 - away / (REACH * REACH)) ** 2 / (away + 4) ** 1.5;
        weight[r * cols + c] += w;
        sum[r * cols + c] += w * y;
      }
    }
  }

  // Hills rise away from the road. Blurred, so there is no sharp ridge halfway between two parts of the road.
  const hills = Float32Array.from(map.D, (d) => 42 * (1 - Math.exp(-Math.max(0, Math.abs(d) - 25) / 300)));
  for (let round = 0; round < 2; round++) blur(hills, cols, rows, 12);

  const OPEN = 0.0008; // the pull of the open country; as strong as the road at about 25 m
  const height = new Float32Array(cols * rows), plain = new Float32Array(cols * rows);
  for (let r = 0, k = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++, k++) {
      const x = grid.xAt(c), z = grid.zAt(r), a = Math.abs(map.D[k]);
      const shore = lake ? -lake.inside(x, z) : Infinity;
      const byLake = 1 - smooth(shore, 10, 130);
      let open = country(x, z, seed);
      open += hills[k] * (0.5 + fbm(x * 0.006 + 40, z * 0.006, 2)) * (1 - 0.8 * byLake);
      if (byLake > 0) open = lerp(open, lake.y + 0.8 + 0.02 * Math.max(0, shore), byLake);
      let base = (sum[k] + OPEN * open) / (weight[k] + OPEN) + 0.35;
      if (lake) base = Math.max(base, lake.y + 0.45 - 30 * smooth(shore, 15, 90)); // the shore stands above the ice

      const drifts = 1.9 * (fbm(x * 0.055 + 5, -z * 0.055, 4) - 0.45) * smooth(a, 5, 15);
      const ripples = 0.1 * (fbm(x * 0.33 - z * 0.07, -z * 0.21, 3) - 0.5);
      const swells = a > 20 ? 5 * (fbm(x * 0.012, 3 - z * 0.012, 3) - 0.5) * smooth(a, 20, 70) * (1 - byLake) : 0;
      const bottom = lake ? smooth(-shore, -4, 9) : 0;
      plain[k] = bottom ? lerp(base, lake.y - 1.6, bottom) : base;
      height[k] = bottom ? lerp(base + drifts + ripples, lake.y - 1.6, bottom) : base + drifts + ripples + swells;
    }
  }

  // The height between grid points lies on the same triangles that are drawn.
  const read = (list) => (x, z) => {
    const u0 = clamp((x - grid.x0) / CELL, 0, cols - 1.001), v0 = clamp((z - grid.z0) / CELL, 0, rows - 1.001);
    const c = Math.floor(u0), r = Math.floor(v0), u = u0 - c, v = v0 - r, k = r * cols + c;
    const right = list[k + 1], below = list[k + cols];
    return u + v < 1
      ? list[k] + (right - list[k]) * u + (below - list[k]) * v
      : list[k + cols + 1] + (below - list[k + cols + 1]) * (1 - u) + (right - list[k + cols + 1]) * (1 - v);
  };
  return { height, plain, heightAt: read(height), plainAt: read(plain) };
}
