// 12 km of worn-down peaks around the valley, from a height picture.
import * as THREE from 'three';
import { dress } from './material.js';
import { assetUrl } from './assets.js';
import mountainCode from './glsl/mountain.glsl?raw';

export async function createMountains() {
  const image = await new THREE.ImageLoader().loadAsync(assetUrl('mount_h8.png'));
  const size = image.width;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, size, size).data;

  const geometry = new THREE.PlaneGeometry(12000, 12000, size - 1, size - 1).rotateX(-Math.PI / 2);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const height = (pixels[i * 4] * 256 + pixels[i * 4 + 1]) / 65535; // red and green together hold 16 bits
    position.setY(i, height * 4000 * 0.42 - 40);
  }
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  const material = dress(new THREE.MeshStandardMaterial({ color: '#dfe6ee', roughness: 0.9 }), {
    key: 'mount', varyings: 'varying vec2 vM;', vertex: 'vM = uv;', fragment: mountainCode,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.y = -0.35;
  return {
    object: mesh,
    // they move along with the car, a little slower, so they seem endless
    update(s) { mesh.position.set(120, 0.006 * s, -300 - 0.82 * s); },
  };
}
