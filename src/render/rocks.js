// Boulders with snow on their backs, in two levels of detail.
import * as THREE from 'three';
import { smooth } from '../core/math.js';
import { fbm, hash, seededRandom } from '../core/noise.js';
import { LAKE, LENGTH, ZONES, insideLake, roadX } from '../core/road.js';
import { ground } from '../core/height.js';
import { dress } from './material.js';
import rockCode from './glsl/rock.glsl?raw';

const SHAPES = 4, STRETCH = 90;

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

function placeRocks() {
  const random = seededRandom(777);
  const byShape = Array.from({ length: SHAPES }, () => []);
  for (let i = 0; i < 1150; i++) {
    const inField = i > 1000; // the last ones fill the rocky stretch
    const s = inField ? ZONES.rocks[0] + random() * (ZONES.rocks[1] - ZONES.rocks[0]) : random() * (LENGTH - 60) - 20;
    const side = random() < 0.5 ? -1 : 1;
    const a = inField ? 5.2 + random() ** 1.5 * 16 : 4.9 + random() ** 2 * 40;
    const size = (0.35 + 1.7 * random() ** 3 * smooth(a, 5, 9) + 0.25) * (inField ? 1.5 : 1);
    const turn = random();
    if (s > LAKE.from - 40 && s < LAKE.to + 40 && insideLake(side * a, s) > -3) continue;
    byShape[i % SHAPES].push({ x: side * a + roadX(s), y: ground(side * a, s) + size * 0.12, z: -s, size, turn });
  }
  return byShape;
}

export function createRocks() {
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
  placeRocks().forEach((rocks, shape) => {
    toy.add(instances(new THREE.IcosahedronGeometry(1, 1), toyMaterial, rocks));
    const fine = boulder(shape, 24), rough = boulder(shape, 8);
    const stretches = Map.groupBy(rocks, (r) => Math.floor(-r.z / STRETCH));
    stretches.forEach((list, k) => {
      const [near, far] = [fine, rough].map((geometry) => {
        const mesh = instances(geometry, material, list);
        mesh.castShadow = mesh.receiveShadow = true;
        return mesh;
      });
      real.add(near, far);
      groups.push({ near, far, z: -(k + 0.5) * STRETCH });
    });
  });
  const object = new THREE.Group();
  object.add(real, toy);
  return {
    object, real, toy,
    update(cameraZ, reach) {
      for (const g of groups) {
        g.near.visible = Math.abs(g.z - cameraZ) < reach;
        g.far.visible = !g.near.visible;
      }
    },
  };
}
