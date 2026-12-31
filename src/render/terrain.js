// The ground mesh: a fine band around the road and a coarse one beyond it, cut into pieces 72 m long.
// Pieces far from the car are drawn with fewer points.
import * as THREE from 'three';
import { clamp, smooth } from '../core/math.js';
import { LENGTH, ZONES, roadX, zone } from '../core/road.js';
import { flatGround, ground } from '../core/height.js';
import { dress } from './material.js';
import snow from './glsl/snow.glsl?raw';

const BEHIND = 30; // metres of ground behind the start of the road
const PIECE = 72;
const SKIRT = 0.45; // a flap hanging from both ends of a piece, hides cracks between levels of detail

const steps = (from, to, step, inclusive = false) => {
  const list = [];
  for (let x = from; inclusive ? x <= to : x < to; x += step) list.push(x);
  return list;
};
const NEAR = [...steps(0, 2.4, 0.075), ...steps(2.4, 6, 0.15), ...steps(6, 14.4, 0.4, true)];
const FAR = [...steps(13.8, 44, 1.3), ...steps(44, 330, 9, true)];
const mirrored = (list) => list.map((x) => -x).reverse();

const snowMaterial = () =>
  dress(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 }), {
    key: 'snow',
    varyings: 'varying float vD, vCrest, vZ;',
    vertexHead: 'attribute float fy, dd, crest, iz; attribute vec3 n0;',
    vertex: 'transformed.y += fy * (1.0 - n[1]); vD = dd; vCrest = crest; vZ = iz;',
    fragment: snow,
    patch(shader) {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(mix(n0, normal, n[1]));');
    },
  });

// across = the d of every point in a row, along = metres between rows, sink = how far to lower it (the coarse band lies under the fine one)
function buildBand(across, along, sink, material) {
  const coarse = sink > 0;
  const perPiece = Math.round(PIECE / along);
  const cols = across.length;
  const rows = Math.floor((LENGTH + BEHIND) / perPiece / along) * perPiece + 1;
  const sAt = (row) => row * along - BEHIND;
  const isGap = (a, b) => across[b] - across[a] > 1.5 && across[a] < 0 && across[b] > 0; // the coarse band is open in the middle

  const height = new Float32Array(rows * cols);
  const flat = new Float32Array(rows * cols);
  for (let row = 0, k = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++, k++) {
      height[k] = ground(across[col], sAt(row)) - sink;
      flat[k] = flatGround(across[col], sAt(row)) - sink;
    }
  }

  const normalAt = (h, row, col) => {
    const r0 = Math.max(0, row - 1), r1 = Math.min(rows - 1, row + 1);
    const c0 = Math.max(0, col - 1), c1 = Math.min(cols - 1, col + 1);
    const metres = (r1 - r0) * along;
    const slopeAcross = (h[row * cols + c1] - h[row * cols + c0]) / (across[c1] - across[c0]);
    const roadSlant = (roadX(sAt(r1)) - roadX(sAt(r0))) / metres;
    const slopeAlong = (h[r1 * cols + col] - h[r0 * cols + col]) / metres - slopeAcross * roadSlant;
    const length = Math.hypot(slopeAcross, 1, slopeAlong);
    return [-slopeAcross / length, 1 / length, slopeAlong / length];
  };

  // How far a point stands above its neighbours: thin crests let the sun through.
  const above = (row, col, reachAlong, reachAcross) => {
    const k = row * cols + col;
    const before = Math.max(0, row - reachAlong) * cols + col;
    const after = Math.min(rows - 1, row + reachAlong) * cols + col;
    const side = Math.min(reachAcross, col, cols - 1 - col);
    return height[k] - 0.25 * (height[before] + height[after] + height[k - side] + height[k + side]);
  };
  const crestAt = (row, col) => {
    const a = Math.abs(across[col]);
    const small = above(row, col, 3, 2) * (coarse ? 1.5 : 9);
    const wide = coarse ? 0 : above(row, col, 7, 5) * 3.4;
    return clamp(Math.max(small, wide)) * (coarse ? 0.4 * smooth(a, 14, 30) : 1 - smooth(a, 8, 14));
  };

  // Which points make the triangles, for every, every 2nd and every 4th row and column.
  const body = (perPiece + 1) * cols; // points before the skirt
  const ends = [[0, body], [perPiece * cols, body + cols]]; // [first point of an end row, first of its skirt]
  const skirt = [];
  for (const [top, bottom] of ends) {
    for (let col = 0; col < cols - 1; col++) {
      if (isGap(col, col + 1)) continue;
      const p = top + col, q = bottom + col;
      skirt.push(p, q, p + 1, p + 1, q, q + 1, p, p + 1, q, p + 1, q + 1, q); // seen from both sides
    }
  }
  const gapAt = across.findIndex((_, col) => col < cols - 1 && isGap(col, col + 1));
  const indexFor = (skip) => {
    const keep = new Set([cols - 1]);
    for (let col = 0; col < cols - 1; col += skip) keep.add(col);
    if (coarse && gapAt >= 0) keep.add(gapAt).add(gapAt + 1);
    const list = [...keep].sort((a, b) => a - b);
    const index = [];
    for (let row = 0; row < perPiece; row += skip) {
      const next = Math.min(perPiece, row + skip);
      for (let i = 0; i < list.length - 1; i++) {
        const [left, right] = [list[i], list[i + 1]];
        if (isGap(left, right)) continue;
        const a = row * cols + left, b = row * cols + right, c = next * cols + left, d = next * cols + right;
        index.push(a, b, c, b, d, c);
      }
    }
    return new THREE.BufferAttribute(new Uint32Array([...index, ...skirt]), 1);
  };
  const indexes = [1, 2, 4].map(indexFor);

  const pieces = [];
  for (let first = 0; first + perPiece < rows; first += perPiece) {
    const points = body + 2 * cols;
    const position = new Float32Array(points * 3);
    const normal = new Int8Array(points * 4);
    const flatNormal = new Int8Array(points * 4);
    const extra = new Float32Array(points * 4); // fy, dd, crest, iz

    for (let i = 0, k = 0; i <= perPiece; i++) {
      const row = first + i;
      const s = sAt(row);
      const x = roadX(s);
      const icy = zone(s, ZONES.ice, 12);
      for (let col = 0; col < cols; col++, k++) {
        const g = row * cols + col;
        position.set([across[col] + x, height[g], -s], k * 3);
        normal.set(normalAt(height, row, col).map((c) => c * 127), k * 4);
        flatNormal.set(normalAt(flat, row, col).map((c) => c * 127), k * 4);
        extra.set([flat[g] - height[g], across[col], crestAt(row, col), icy], k * 4);
      }
    }
    for (const [top, bottom] of ends) {
      position.copyWithin(bottom * 3, top * 3, (top + cols) * 3);
      for (const array of [normal, flatNormal, extra]) array.copyWithin(bottom * 4, top * 4, (top + cols) * 4);
      for (let col = 0; col < cols; col++) position[(bottom + col) * 3 + 1] -= SKIRT;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setIndex(indexes[0]);
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true));
    geometry.setAttribute('n0', new THREE.BufferAttribute(flatNormal, 4, true));
    const buffer = new THREE.InterleavedBuffer(extra, 4);
    ['fy', 'dd', 'crest', 'iz'].forEach((name, i) => geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(buffer, 1, i)));
    geometry.computeBoundingSphere();
    geometry.boundingSphere.radius += 3;

    const levels = indexes.map((index, i) => {
      if (i === 0) return geometry;
      const g = new THREE.BufferGeometry();
      for (const name in geometry.attributes) g.setAttribute(name, geometry.attributes[name]);
      g.setIndex(index);
      g.boundingSphere = geometry.boundingSphere;
      return g;
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    pieces.push({ mesh, levels, z: -sAt(first + perPiece / 2) });
  }
  return pieces;
}

export function createTerrain() {
  const material = snowMaterial();
  const pieces = [
    ...buildBand([...mirrored(NEAR.slice(1)), ...NEAR], 0.36, 0, material),
    ...buildBand([...mirrored(FAR), ...FAR], 1.44, 0.03, material),
  ];
  const object = new THREE.Group();
  object.add(...pieces.map((p) => p.mesh));
  return {
    object,
    // picks how finely each piece is drawn, by its distance to the camera
    update(cameraZ) {
      for (const { mesh, levels, z } of pieces) {
        const away = Math.abs(z - cameraZ);
        mesh.geometry = levels[away < 64 ? 0 : away < 170 ? 1 : 2];
      }
    },
  };
}
