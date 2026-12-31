// One spruce: many drooping branches around a trunk. Every branch is a small bent strip with a picture of a branch on it.
import * as THREE from 'three';
import { lerp } from '../core/math.js';
import { seededRandom } from '../core/noise.js';

const PARTS = 3; // pieces along a branch

// slim = width of the tree as a share of its height
export function spruceGeometry(seed, height, slim) {
  const random = seededRandom(seed * 7919 + 13);
  const position = [], normal = [], uv = [], index = [];
  const branches = Math.round((92 + height * 7.5) * 0.62);

  for (let i = 0; i < branches; i++) {
    const f = 0.07 + 0.93 * (i / branches) ** 0.92; // 0 at the ground, 1 at the top
    const y = f * height * 0.985;
    const length = (slim * height * (1 - f) ** 0.92 + 0.1 + 0.22 * (1 - f)) * (0.62 + 0.62 * random());
    const angle = i * 2.39996 + 0.5 * random();
    const rise = lerp(-0.1, 0.75, f ** 2.2) + 0.12 * (random() - 0.5);
    const droop = lerp(0.62, 0.22, f) * (0.8 + 0.4 * random());
    const width = (length * 0.8 + 0.05) * 1.28;
    const picture = Math.floor(random() * 4);
    const ca = Math.cos(angle), sa = Math.sin(angle);

    // two strips per branch, the second one turned, so it has body from every side
    for (let twin = 0; twin < 2; twin++) {
      const base = position.length / 3;
      const roll = twin ? 1.15 * (random() < 0.5 ? 1 : -1) : 0.15 * (random() - 0.5);
      const reach = twin ? length * 0.86 : length;
      for (let a = 0; a <= PARTS; a++) {
        const u = a / PARTS;
        const r = u * reach;
        const h = y + r * rise * (1 - 0.35 * u) - droop * reach * u * u * 0.62;
        for (let b = -1; b <= 1; b++) {
          const w = b * width * 0.5;
          const wx = w * Math.cos(roll);
          const wy = w * Math.sin(roll) - Math.abs(b) * width * 0.16;
          position.push(ca * r - sa * wx, h + wy, sa * r + ca * wx);
          const nx = ca * 0.45 - sa * b * 0.35, nz = sa * 0.45 + ca * b * 0.35, l = Math.hypot(nx, 0.8, nz);
          normal.push(nx / l, 0.8 / l, nz / l);
          uv.push((picture + 0.5 + b * 0.49) / 4, u * 0.985 + 0.008);
        }
      }
      for (let a = 0; a < PARTS; a++) {
        for (let b = 0; b < 2; b++) {
          const q = base + a * 3 + b;
          index.push(q, q + 1, q + 3, q + 1, q + 4, q + 3);
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}
