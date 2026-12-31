// The frozen lake: one flat sheet that lies across the road and mirrors the world (see mirror.js).
import * as THREE from 'three';
import { LAKE, roadX } from '../core/road.js';
import { dress } from './material.js';
import lake from './glsl/lake.glsl?raw';

export function createLake() {
  const COLS = 80, ROWS = 70, from = LAKE.from - 26, to = LAKE.to + 26;
  const position = [], side = [], index = [];
  for (let row = 0; row <= ROWS; row++) {
    for (let col = 0; col <= COLS; col++) {
      const s = from + ((to - from) * row) / ROWS;
      const d = -215 + (365 * col) / COLS;
      position.push(d + roadX(s), LAKE.y, -s);
      side.push(d);
      if (row === ROWS || col === COLS) continue;
      const k = row * (COLS + 1) + col, next = k + COLS + 1;
      index.push(k, k + 1, next, k + 1, next + 1, next);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('dd', new THREE.Float32BufferAttribute(side, 1));
  geometry.setIndex(index);
  geometry.computeVertexNormals();

  const material = dress(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 }), {
    key: 'lake',
    varyings: 'varying float vD;',
    vertexHead: 'attribute float dd;',
    vertex: 'vD = dd;',
    fragmentHead: 'uniform sampler2D tRefl; uniform mat4 RM;',
    fragment: lake,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}
