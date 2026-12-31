// The sunset: a dome you see, and the light it throws on everything (an environment map).
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { assetUrl, loadTexture } from './assets.js';
import { uniforms } from './uniforms.js';
import skyCode from './glsl/sky.glsl?raw';
import plainSkyCode from './glsl/plain-sky.glsl?raw';

// sunAzimuth = compass direction of the sun, in radians right of straight ahead
export async function createSky(renderer, sunAzimuth) {
  const [hdr, map] = await Promise.all([
    new HDRLoader().loadAsync(assetUrl('sky.hdr')),
    loadTexture('sky.webp', { repeat: false }),
  ]);
  const generator = new THREE.PMREMGenerator(renderer);
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const environment = generator.fromEquirectangular(hdr).texture;
  hdr.dispose();

  map.wrapS = THREE.RepeatWrapping;
  map.generateMipmaps = false;
  map.minFilter = THREE.LinearFilter;
  const { n, night, sunD, sunC } = uniforms;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(1, 64, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false,
      uniforms: { map: { value: map }, az: { value: sunAzimuth }, n, night, sunD, sunC },
      vertexShader: `varying vec3 d;
        void main() {
          d = position;
          vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
          gl_Position = p.xyww;
        }`,
      fragmentShader: skyCode,
    }),
  );
  dome.frustumCulled = false;
  dome.renderOrder = -100;

  const daylight = new THREE.Scene();
  daylight.add(new THREE.Mesh(
    new THREE.SphereGeometry(50, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: plainSkyCode,
    }),
  ));
  const plainEnvironment = generator.fromScene(daylight).texture;
  generator.dispose();
  return { dome, environment, plainEnvironment };
}
