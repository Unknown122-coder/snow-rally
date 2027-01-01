// The frozen lake: one flat sheet that lies across the road and mirrors the world (see mirror.js).
// It ends just outside the shore, under the snow: further out the road may run lower than the ice.
import * as THREE from 'three';
import { dress } from './material.js';
import lakeCode from './glsl/lake.glsl?raw';

const CELL = 4;
const SHORE = 4; // metres outside the shore where the sheet ends; the ground starts sinking under the ice there

export function createLake(stage) {
  const { lake, track } = stage, half = Math.ceil(lake.reach / CELL), n = half * 2 + 1;
  const position = [], road = [], index = [], inside = [];
  const middle = track.locate(lake.x, lake.z, (lake.from + lake.to) / 2).s;
  for (let row = 0; row < n; row++) {
    for (let col = 0; col < n; col++) {
      const x = lake.x + (col - half) * CELL, z = lake.z + (row - half) * CELL;
      const at = track.locate(x, z, middle);
      position.push(x, lake.y, z);
      road.push(at.s, at.d);
      inside.push(lake.inside(x, z) > -SHORE);
    }
  }
  for (let row = 0; row < n - 1; row++) {
    for (let col = 0; col < n - 1; col++) {
      const k = row * n + col;
      if (inside[k] || inside[k + 1] || inside[k + n] || inside[k + n + 1]) index.push(k, k + n, k + 1, k + 1, k + n, k + n + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('road', new THREE.Float32BufferAttribute(road, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  const material = dress(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 }), {
    key: 'lake',
    varyings: 'varying float vD, vS;',
    vertexHead: 'attribute vec2 road;',
    vertex: 'vS = road.x; vD = road.y;',
    fragmentHead: 'uniform sampler2D tRefl; uniform mat4 RM;',
    fragment: lakeCode,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}
