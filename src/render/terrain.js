// The ground, in two parts that meet at exactly the same height:
//   the strip: very fine, follows the road, about 14 m to each side
//   the land: square tiles with a point every 2 m, everywhere else
// Both are drawn with fewer points far from the camera.
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../core/math.js';
import { CELL, STRIP, TILE } from '../core/land.js';
import { dress } from './material.js';
import snow from './glsl/snow.glsl?raw';

const LEVELS = [1, 2, 4]; // draw every point, every 2nd, every 4th
const ROW = 0.36; // metres between the rows of the strip
const PIECE_ROWS = 200; // 72 m
const OVERLAP = 0.8; // metres the land reaches under the edge of the strip; less leaves gaps inside a hairpin

const steps = (from, to, step, inclusive = false) => {
  const list = [];
  for (let x = from; inclusive ? x <= to : x < to; x += step) list.push(x);
  return list;
};
const ACROSS = [...steps(0, 2.4, 0.075), ...steps(2.4, 7.2, 0.16), ...steps(7.2, STRIP, 0.4), STRIP];
const COLUMNS = [...ACROSS.slice(1).map((x) => -x).reverse(), ...ACROSS];

const snowMaterial = () =>
  dress(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 }), {
    key: 'snow',
    varyings: 'varying float vD, vS, vCrest, vZ; varying vec2 vDir;',
    vertexHead: 'attribute vec3 road; attribute vec4 extra; attribute vec3 n0;',
    vertex: 'transformed.y += road.z * (1.0 - n[1]); vS = road.x; vD = road.y; vCrest = extra.x; vZ = extra.y; vDir = extra.zw;',
    fragment: snow,
    patch(shader) {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(mix(n0, normal, n[1]));');
    },
  });

// The arrays of one mesh. road = s, d, height without noise. extra = thin crest, ice, direction to the right of the road
class Points {
  constructor(count) {
    this.position = new Float32Array(count * 3);
    this.normal = new Int8Array(count * 4);
    this.flatNormal = new Int8Array(count * 4);
    this.road = new Float32Array(count * 3);
    this.extra = new Int8Array(count * 4);
  }
  set(k, x, y, z, normal, flatNormal, s, d, flatY, crest, ice, rightX, rightZ) {
    this.position[k * 3] = x; this.position[k * 3 + 1] = y; this.position[k * 3 + 2] = z;
    for (let i = 0; i < 3; i++) { this.normal[k * 4 + i] = normal[i] * 127; this.flatNormal[k * 4 + i] = flatNormal[i] * 127; }
    this.road[k * 3] = s; this.road[k * 3 + 1] = d; this.road[k * 3 + 2] = flatY - y;
    this.extra[k * 4] = crest * 127; this.extra[k * 4 + 1] = ice * 127; this.extra[k * 4 + 2] = rightX * 127; this.extra[k * 4 + 3] = rightZ * 127;
  }
  // a copy of point `from`, `drop` metres lower: hangs from an edge and hides cracks
  hang(k, from, drop) {
    for (const [list, size] of [[this.position, 3], [this.road, 3], [this.normal, 4], [this.flatNormal, 4], [this.extra, 4]]) list.copyWithin(k * size, from * size, from * size + size);
    this.position[k * 3 + 1] -= drop;
  }
  geometries(indexes) {
    const attributes = {
      position: new THREE.BufferAttribute(this.position, 3),
      normal: new THREE.BufferAttribute(this.normal, 4, true),
      n0: new THREE.BufferAttribute(this.flatNormal, 4, true),
      road: new THREE.BufferAttribute(this.road, 3),
      extra: new THREE.BufferAttribute(this.extra, 4, true),
    };
    let sphere;
    return indexes.map((index) => {
      const g = new THREE.BufferGeometry();
      for (const name in attributes) g.setAttribute(name, attributes[name]);
      g.setIndex(index);
      if (!sphere) { g.computeBoundingSphere(); sphere = g.boundingSphere; sphere.radius += 3; }
      g.boundingSphere = sphere;
      return g;
    });
  }
}
const indexOf = (list) => new THREE.BufferAttribute(new Uint32Array(list), 1);
const bothSides = (list, a, b, a2, b2) => list.push(a, a2, b, b, a2, b2, a, b, a2, b, b2, a2);

function buildStrip(stage, landNormal) {
  const { track } = stage, cols = COLUMNS.length;
  const rows = Math.floor(track.length / ROW / PIECE_ROWS) * PIECE_ROWS + 1;
  const count = rows * cols;
  const X = new Float32Array(count), Y = new Float32Array(count), Z = new Float32Array(count), FLAT = new Float32Array(count), D = new Float32Array(count);
  const right = new Float32Array(rows * 2);

  for (let row = 0, k = 0; row < rows; row++) {
    const s = row * ROW, { x, z, h } = track.middle(s), rx = Math.cos(h), rz = Math.sin(h);
    const reach = [stage.stripWidth(s, -1), stage.stripWidth(s, 1)];
    right[row * 2] = rx;
    right[row * 2 + 1] = rz;
    for (let col = 0; col < cols; col++, k++) {
      const a = Math.abs(COLUMNS[col]), side = Math.sign(COLUMNS[col]);
      const d = side * (a <= 7.2 ? a : 7.2 + ((a - 7.2) * (reach[side > 0 ? 1 : 0] - 7.2)) / (STRIP - 7.2)); // squeezed where there is less room
      X[k] = x + rx * d;
      Z[k] = z + rz * d;
      D[k] = d;
      Y[k] = stage.ground(X[k], Z[k], s, d);
      FLAT[k] = stage.flatGround(X[k], Z[k], s, d);
    }
  }

  const normal = [0, 0, 0], flatNormal = [0, 0, 0];
  const findNormal = (out, height, row, col) => {
    const l = row * cols + Math.max(0, col - 1), r = row * cols + Math.min(cols - 1, col + 1);
    const b = Math.max(0, row - 1) * cols + col, f = Math.min(rows - 1, row + 1) * cols + col;
    const ax = X[r] - X[l], ay = height[r] - height[l], az = Z[r] - Z[l], bx = X[f] - X[b], by = height[f] - height[b], bz = Z[f] - Z[b];
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    const edge = smooth(Math.abs(COLUMNS[col]), 10, STRIP), length = Math.hypot(nx, ny, nz);
    nx /= length; ny /= length; nz /= length;
    if (edge > 0) { // turn into the light of the land, so no line shows
      const m = landNormal(X[row * cols + col], Z[row * cols + col], height === FLAT);
      nx = lerp(nx, m[0], edge); ny = lerp(ny, m[1], edge); nz = lerp(nz, m[2], edge);
    }
    out[0] = nx; out[1] = ny; out[2] = nz;
  };
  // how far a point stands above its neighbours: thin crests let the sun through
  const above = (row, col, along, across) => {
    const k = row * cols + col, side = Math.min(across, col, cols - 1 - col);
    return Y[k] - 0.25 * (Y[Math.max(0, row - along) * cols + col] + Y[Math.min(rows - 1, row + along) * cols + col] + Y[k - side] + Y[k + side]);
  };

  // columns 0 and last hang down along the sides, both end rows hang down as well
  const body = (PIECE_ROWS + 1) * cols, ends = body, sides = body + 2 * cols;
  const middle = (cols - 1) / 2;
  const indexes = LEVELS.map((skip) => {
    const keep = steps(0, middle, skip, true).map((k) => middle - k); // counted from the middle, so both sides are alike
    const list = [...new Set([0, ...keep, ...keep.map((k) => cols - 1 - k), cols - 1])].sort((a, b) => a - b);
    const index = [];
    for (let row = 0; row < PIECE_ROWS; row += skip) {
      for (let i = 0; i < list.length - 1; i++) {
        const a = row * cols + list[i], b = row * cols + list[i + 1], c = a + skip * cols, d = b + skip * cols;
        index.push(a, b, c, b, d, c);
      }
    }
    // the flaps use the same points as the edge they hang from, or slivers would stay open
    for (let i = 0; i < list.length - 1; i++) {
      const [l, r] = [list[i], list[i + 1]], last = PIECE_ROWS * cols;
      bothSides(index, l, r, ends + l, ends + r);
      bothSides(index, last + l, last + r, ends + cols + l, ends + cols + r);
    }
    for (let row = 0; row < PIECE_ROWS; row += skip) {
      for (const [col, side] of [[0, 0], [cols - 1, 1]]) {
        const n = row + skip;
        bothSides(index, row * cols + col, n * cols + col, sides + row * 2 + side, sides + n * 2 + side);
      }
    }
    return indexOf(index);
  });

  const pieces = [];
  for (let first = 0; first + PIECE_ROWS < rows; first += PIECE_ROWS) {
    const points = new Points(sides + (PIECE_ROWS + 1) * 2);
    for (let i = 0, k = 0; i <= PIECE_ROWS; i++) {
      const row = first + i, s = row * ROW, ice = stage.zone('ice', s, 12);
      for (let col = 0; col < cols; col++, k++) {
        const g = row * cols + col;
        findNormal(normal, Y, row, col);
        findNormal(flatNormal, FLAT, row, col);
        const crest = clamp(Math.max(above(row, col, 3, 2) * 9, above(row, col, 7, 5) * 3.4)) * (1 - smooth(Math.abs(D[g]), 8, 14));
        points.set(k, X[g], Y[g], Z[g], normal, flatNormal, s, D[g], FLAT[g], crest, ice, right[row * 2], right[row * 2 + 1]);
      }
      points.hang(sides + i * 2, i * cols, 1);
      points.hang(sides + i * 2 + 1, i * cols + cols - 1, 1);
    }
    for (let col = 0; col < cols; col++) {
      points.hang(ends + col, col, 0.45);
      points.hang(ends + cols + col, PIECE_ROWS * cols + col, 0.45);
    }
    pieces.push({ levels: points.geometries(indexes), near: [50, 150] });
  }
  return pieces;
}

function buildLand(stage, landNormal) {
  const { grid, map, land, track } = stage, { cols } = grid, N = TILE / CELL, side = N + 1;
  const stripEnd = Math.floor(track.length / ROW / PIECE_ROWS) * PIECE_ROWS * ROW;
  // how deep each point lies inside the strip; 0 or less is outside
  const depthAt = (g) => {
    const s = map.S[g];
    return s < 3 || s > stripEnd - 3 ? -1 : stage.stripWidth(s, map.D[g]) - Math.abs(map.D[g]);
  };

  const border = []; // the points around a tile, in order
  for (let i = 0; i < N; i++) border.push(i);
  for (let i = 0; i < N; i++) border.push(i * side + N);
  for (let i = N; i > 0; i--) border.push(N * side + i);
  for (let i = N; i > 0; i--) border.push(i * side);
  const makeIndex = (skip, depth) => {
    const index = [], hidden = (k) => depth && depth[k] > OVERLAP;
    const add = (a, b, c) => { if (!(hidden(a) && hidden(b) && hidden(c))) index.push(a, b, c); };
    // a big square can have its corners under two arms of a hairpin and open land between them
    const covered = (r, c, size) => {
      for (let i = 0; i <= size; i++) for (let j = 0; j <= size; j++) if (!hidden((r + i) * side + c + j)) return false;
      return true;
    };
    for (let r = 0; r < N; r += skip) {
      for (let c = 0; c < N; c += skip) {
        const a = r * side + c, b = a + skip, e = a + skip * side, f = e + skip;
        if (skip > 1 && !covered(r, c, skip)) index.push(a, e, b, b, e, f);
        else {
          add(a, e, b);
          add(b, e, f);
        }
      }
    }
    for (let i = 0; i < border.length; i += skip) {
      const j = (i + skip) % border.length;
      bothSides(index, border[i], border[j], side * side + i, side * side + j);
    }
    return indexOf(index);
  };
  const open = LEVELS.map((skip) => makeIndex(skip)); // for tiles without a road

  const pieces = [];
  for (let r0 = 0; r0 + N < grid.rows; r0 += N) {
    for (let c0 = 0; c0 + N < cols; c0 += N) {
      const points = new Points(side * side + border.length), depth = new Float32Array(side * side);
      let hasRoad = false;
      for (let r = 0, k = 0; r < side; r++) {
        for (let c = 0; c < side; c++, k++) {
          const g = (r0 + r) * cols + c0 + c, x = grid.xAt(c0 + c), z = grid.zAt(r0 + r), y = land.height[g], a = Math.abs(map.D[g]);
          depth[k] = depthAt(g);
          if (depth[k] > 0) hasRoad = true;
          const sink = depth[k] > 0 ? 0.03 + 0.3 * Math.max(0, depth[k] - 2.9) : 0; // under the strip
          const l = Math.max(0, c0 + c - 3), m = Math.min(cols - 1, c0 + c + 3), t = Math.max(0, r0 + r - 3), b = Math.min(grid.rows - 1, r0 + r + 3);
          const above = y - 0.25 * (land.height[(r0 + r) * cols + l] + land.height[(r0 + r) * cols + m] + land.height[t * cols + c0 + c] + land.height[b * cols + c0 + c]);
          points.set(k, x, y - sink, z, landNormal(x, z), landNormal(x, z, true), map.S[g], map.D[g], land.plain[g] - sink, clamp(above * 1.5) * 0.4 * smooth(a, 14, 30), 0, 1, 0);
        }
      }
      border.forEach((from, i) => points.hang(side * side + i, from, 2));
      pieces.push({ levels: points.geometries(hasRoad ? LEVELS.map((skip) => makeIndex(skip, depth)) : open), near: [70, 260] });
    }
  }
  return pieces;
}

export function createTerrain(stage) {
  const { land } = stage;
  const landNormal = (x, z, flat) => {
    const at = flat ? land.plainAt : land.heightAt;
    const nx = at(x - CELL, z) - at(x + CELL, z), nz = at(x, z - CELL) - at(x, z + CELL), length = Math.hypot(nx, 2 * CELL, nz);
    return [nx / length, (2 * CELL) / length, nz / length];
  };
  const material = snowMaterial();
  const object = new THREE.Group();
  const pieces = [...buildStrip(stage, landNormal), ...buildLand(stage, landNormal)].map(({ levels, near }) => {
    const mesh = new THREE.Mesh(levels[0], material);
    mesh.receiveShadow = true;
    object.add(mesh);
    return { mesh, levels, near, sphere: levels[0].boundingSphere };
  });
  return {
    object,
    // picks how finely each piece is drawn, by the distance from the camera to its edge
    update(camera) {
      for (const { mesh, levels, near, sphere } of pieces) {
        const away = sphere.center.distanceTo(camera) - sphere.radius;
        mesh.geometry = levels[away < near[0] - 36 ? 0 : away < near[1] - 36 ? 1 : 2];
      }
    },
  };
}
