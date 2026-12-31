// Boulders with snow on their backs, in two levels of detail.
import * as THREE from 'three';
import { smooth } from '../core/math.js';
import { fbm, hash, seededRandom } from '../core/noise.js';
import { dress } from './material.js';
import rockCode from './glsl/rock.glsl?raw';

const SHAPES = 4, TILE = 80;

// A ball cut by nine flat faces, then roughened.
function boulder(shape, detail) {
  const geometry = new THREE.IcosahedronGeometry(1, detail);
  const position = geometry.attributes.position;
  const v = new THREE.Vector3();
  const cuts = Array.from({ length: 9 }, (_, c) => {
    const angle = hash(shape * 31 + c) * 6.28, z = hash(shape * 57 + c * 3) * 2 - 1, r = Math.sqrt(1 - z * z);
    return { x: r * Math.cos(angle), y: z, z: r * Math.sin(angle), depth: 0.72 + 0.25 * hash(shape * 91 + c * 7) };
  });
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    let r = 1;
    for (const c of cuts) r = Math.min(r, c.depth / Math.max(v.x * c.x + v.y * c.y + v.z * c.z, 0.35));
    r *= 0.94 + 0.16 * fbm(v.x * 2 + shape * 9 + v.z, v.y * 2 + v.z * 1.3, 4);
    position.setXYZ(i, v.x * r, v.y * r * 0.82, v.z * r);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function placeRocks(stage) {
  const { track, lake } = stage;
  const random = seededRandom(777);
  const byShape = Array.from({ length: SHAPES }, () => []);
  const put = (i, s, d, size) => {
    const turn = random(), p = track.point(s, d), at = stage.locate(p.x, p.z);
    if (lake && lake.inside(p.x, p.z) > -3) return;
    if (Math.abs(at.d) < Math.abs(d) - 0.5) return; // too close to another part of the road
    byShape[i % SHAPES].push({ x: p.x, y: stage.ground(p.x, p.z, at.s, at.d) + size * 0.12, z: p.z, size, turn });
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

export function createRocks(stage) {
  const material = dress(new THREE.MeshStandardMaterial({ color: '#8d8c90', roughness: 0.8 }), { key: 'rock', fragment: rockCode });
  const toyMaterial = new THREE.MeshStandardMaterial({ color: '#9aa3ad', roughness: 0.9, flatShading: true });
  const matrix = new THREE.Matrix4(), rotation = new THREE.Quaternion(), euler = new THREE.Euler();
  const instances = (geometry, mat, rocks) => {
    const mesh = new THREE.InstancedMesh(geometry, mat, rocks.length);
    rocks.forEach((r, i) => {
      rotation.setFromEuler(euler.set(r.turn * 0.5, r.turn * 6.28, r.turn * 0.4));
      const scale = new THREE.Vector3(r.size * (1 + 0.5 * r.turn), r.size, r.size);
      mesh.setMatrixAt(i, matrix.compose(new THREE.Vector3(r.x, r.y, r.z), rotation, scale));
    });
    mesh.computeBoundingSphere();
    return mesh;
  };

  const real = new THREE.Group(), toy = new THREE.Group(), groups = [];
  placeRocks(stage).forEach((rocks, shape) => {
    toy.add(instances(new THREE.IcosahedronGeometry(1, 1), toyMaterial, rocks));
    const fine = boulder(shape, 24), rough = boulder(shape, 8);
    const tiles = Map.groupBy(rocks, (r) => `${Math.floor(r.x / TILE)},${Math.floor(r.z / TILE)}`);
    tiles.forEach((list, key) => {
      const [near, far] = [fine, rough].map((geometry) => {
        const mesh = instances(geometry, material, list);
        mesh.castShadow = mesh.receiveShadow = true;
        return mesh;
      });
      real.add(near, far);
      groups.push({ near, far, center: key.split(',').map((n) => (Number(n) + 0.5) * TILE) });
    });
  });
  const object = new THREE.Group();
  object.add(real, toy);
  return {
    object, real, toy,
    update(camera, reach) {
      for (const g of groups) {
        g.near.visible = Math.hypot(g.center[0] - camera.x, g.center[1] - camera.z) < reach;
        g.far.visible = !g.near.visible;
      }
    },
  };
}
