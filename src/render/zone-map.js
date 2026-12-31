// Tells the shaders what kind of place a point is in. The .glsl side is glsl/zone.glsl.
import * as THREE from 'three';
import { smooth } from '../core/math.js';
import { CELL, blur } from '../core/land.js';
import { uniforms } from './uniforms.js';

const EVERY = 4; // one dot for every 4th grid point, 8 m

export function createZoneMap(stage) {
  const { grid, map } = stage;
  const cols = (grid.cols - 1) / EVERY + 1, rows = (grid.rows - 1) / EVERY + 1;
  const layers = [0, 1, 2].map(() => new Float32Array(cols * rows));
  for (let r = 0, k = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++, k++) {
      const at = r * EVERY * grid.cols + c * EVERY;
      const s = map.S[at], near = 1 - smooth(Math.abs(map.D[at]), 90, 170);
      layers[0][k] = stage.zone('dark', s, 26) * near;
      layers[1][k] = stage.zone('pines', s, 17) * near;
      layers[2][k] = stage.roadY(s);
    }
  }
  for (const layer of layers) blur(layer, cols, rows, 1);
  const data = new Uint16Array(cols * rows * 4);
  for (let k = 0; k < cols * rows; k++) for (let i = 0; i < 3; i++) data[k * 4 + i] = THREE.DataUtils.toHalfFloat(layers[i][k]);
  const texture = new THREE.DataTexture(data, cols, rows, THREE.RGBAFormat, THREE.HalfFloatType);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  uniforms.tZone.value = texture;
  const dot = CELL * EVERY;
  uniforms.zoneBox.value.set(grid.x0 - dot / 2, grid.z0 - dot / 2, 1 / (cols * dot), 1 / (rows * dot));
}
