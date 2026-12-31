// The frozen lake: one flat sheet that lies across the road and mirrors the world (see mirror.js).
import * as THREE from 'three';
import { dress } from './material.js';
import lakeCode from './glsl/lake.glsl?raw';

const CELL = 4;

export function createLake(stage) {
  const { lake, track } = stage, half = Math.ceil(lake.reach / CELL), n = half * 2 + 1;
  const position = [], road = [], index = [];
  const middle = track.locate(lake.x, lake.z, (lake.from + lake.to) / 2).s;
  for (let row = 0; row < n; row++) {
    for (let col = 0; col < n; col++) {
      const x = lake.x + (col - half) * CELL, z = lake.z + (row - half) * CELL;
      const at = track.locate(x, z, middle);
      position.push(x, lake.y, z);
      road.push(at.s, at.d);
      if (row === n - 1 || col === n - 1) continue;
      const k = row * n + col;
      index.push(k, k + n, k + 1, k + 1, k + n, k + n + 1);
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
