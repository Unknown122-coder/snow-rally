// 12 km of worn-down peaks around the valley, from a height picture.
import * as THREE from 'three';
import { lerp, smooth } from '../core/math.js';
import { dress } from './material.js';
import { assetUrl } from './assets.js';
import { uniforms } from './uniforms.js';
import mountainCode from './glsl/mountain.glsl?raw';

export async function createMountains(stage) {
  const image = await new THREE.ImageLoader().loadAsync(assetUrl('mount_h8.png'));
  const size = image.width;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, size, size).data;

  const geometry = new THREE.PlaneGeometry(12000, 12000, size - 1, size - 1).rotateX(-Math.PI / 2).rotateY(-0.35);
  const { x0, x1, z0, z1 } = stage.grid;
  geometry.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const level = stage.roadY(stage.track.length / 2);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const height = (pixels[i * 4] * 256 + pixels[i * 4 + 1]) / 65535; // red and green together hold 16 bits
    const x = position.getX(i), z = position.getZ(i);
    const outside = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
    // low behind the hills at the edge of the stage, full height further out
    position.setY(i, level + lerp(-70, height * 4000 * 0.42 - 40, smooth(outside, 0, 900)));
  }
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  const material = dress(new THREE.MeshStandardMaterial({ color: '#dfe6ee', roughness: 0.9 }), {
    key: 'mount', varyings: 'varying vec2 vM;', vertex: 'vM = uv;', fragment: mountainCode, fragmentHead: 'uniform vec4 landBox;',
  });
  uniforms.landBox.value.set(x0 + 4, z0 + 4, x1 - 4, z1 - 4);
  return new THREE.Mesh(geometry, material);
}
