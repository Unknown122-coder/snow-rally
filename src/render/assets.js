import * as THREE from 'three';

export const assetUrl = (file) => `${import.meta.env.BASE_URL}media/${file}`;

const loader = new THREE.TextureLoader();

export async function loadTexture(file, { color = false, repeat = true } = {}) {
  const texture = await loader.loadAsync(assetUrl(file));
  texture.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 16;
  return texture;
}
