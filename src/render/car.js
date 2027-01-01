// The car: model, paint, dirt and snow on it, lamps.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clamp } from '../core/math.js';
import { assetUrl } from './assets.js';
import { dress } from './material.js';
import { FX, uniforms } from './uniforms.js';
import dirtCode from './glsl/car-dirt.glsl?raw';
import rubberCode from './glsl/car-rubber.glsl?raw';

export const WHEEL = { radius: 0.335, side: 0.805, rear: 1.23, front: -1.27 };

const PAINT = '#ff8412';
const START_NUMBER = 'n56';

// dirt = how much snow and dirt sticks (null: none), reflect = stronger reflections under the plain sky
const PARTS = {
  paint: { roughness: 0.24, clearcoat: 1, reflect: 1.7, extra: 'float fk = h21(floor(uu * 900.0)); col *= 0.93 + 0.16 * fk * n[1];' },
  white: { color: '#eceae4', roughness: 0.32, clearcoat: 0.6, dirt: 0.22 },
  black: { color: '#15161a', roughness: 0.58 },
  glass: { color: '#0a0f16', roughness: 0.05, clearcoat: 1, dirt: 0.4, reflect: 3.2, ior: 2.1 },
  steel: { color: '#b4b8bd', roughness: 0.24, metalness: 1, reflect: 1.8 },
  dark: { color: '#0b0b0d', roughness: 0.92, dirt: null },
  rubber: { color: '#17181a', roughness: 0.86, code: rubberCode },
  rim: { color: '#e2dfd8', roughness: 0.36, metalness: 0.15, clearcoat: 0.3 },
  red: { color: '#a80f0b', roughness: 0.12, clearcoat: 0.8, extra: 'glow += vec3(0.55, 0.018, 0.010) * (1.0 - cake);' },
  amber: { color: '#d9730c', roughness: 0.12, clearcoat: 0.8 },
  clear: { color: '#cdd2d6', roughness: 0.1, clearcoat: 0.8 },
  flap: { color: '#d2cec4', roughness: 0.75 },
  ink: { color: '#101012', roughness: 0.5 },
  number: { color: '#101012', roughness: 0.5, dirt: 0.22 },
  stud: { color: '#c9ccd0', roughness: 0.22, metalness: 1, dirt: null },
  tail: { color: '#ff2a1c', roughness: 0.3, extra: 'glow += vec3(7.5, 0.30, 0.12) * (1.0 - 0.75 * cake);' },
  lamp: { color: '#fff3da', roughness: 0.2, extra: 'glow += vec3(6.0, 5.2, 4.0) * n[10];' },
};
const CLEAN = 'float cake = 0.0, dust = 0.0;';
const isNumber = (name) => /^n\d+$/.test(name);

function partMaterial(name) {
  const part = PARTS[name];
  const { roughness, dirt = 0.42, extra = '', ior = 1.5 } = part;
  const material = new THREE.MeshPhysicalMaterial({ color: part.color ?? PAINT, roughness: 0.5, clearcoatRoughness: 0.1, ior });
  material.userData = { part, uniforms: { rT: { value: roughness } } };
  const surface = part.code ?? (dirt === null ? CLEAN : `#define CAKE ${dirt.toFixed(2)}\n${dirtCode}`);
  return dress(material, {
    key: `car_${name}`,
    varyings: 'varying vec3 vL, vNL;',
    vertex: 'vL = transformed; vNL = objectNormal;',
    fragmentHead: 'uniform float rT;',
    fragment: `${surface}\n${extra}\nrough = mix(0.5, mix(rT, 0.85, max(cake, dust * 0.6)), n[3]);`,
  });
}

// Loads the model as { car_paint: geometry, wheel_rubber: geometry, ... }
export async function loadCarParts() {
  const model = await new GLTFLoader().loadAsync(assetUrl('car.glb'));
  const parts = {};
  model.scene.traverse((o) => { if (o.isMesh) parts[o.name.replace(/\.\d+$/, '')] = o.geometry; });
  return parts;
}

// Body and wheels in one group that can be put where a pose says. Each of them is a list of meshes.
function assemble(body, wheelMeshes) {
  const root = new THREE.Group();
  root.matrixAutoUpdate = false;
  root.add(...body);
  const wheels = [];
  for (const z of [WHEEL.rear, WHEEL.front]) {
    for (const side of [1, -1]) {
      const wheel = new THREE.Group(), spin = new THREE.Group(), tyre = new THREE.Group();
      tyre.add(...wheelMeshes());
      tyre.rotation.z = (-side * Math.PI) / 2;
      spin.add(tyre);
      wheel.add(spin);
      wheel.position.set(side * WHEEL.side, WHEEL.radius, z);
      root.add(wheel);
      wheels.push({ wheel, spin, steers: z < 0 });
    }
  }
  root.traverse((o) => { o.frustumCulled = false; });

  const euler = new THREE.Euler();
  return {
    root,
    place(pose) {
      root.matrix.makeRotationFromEuler(euler.set(pose.p, -pose.h, pose.q, 'YXZ'));
      root.matrix.setPosition(pose.x, pose.y - 0.012, pose.z);
      const drop = clamp(pose.gy - pose.y, -0.13, 0.07); // the wheels reach for the ground
      for (const { wheel, spin, steers } of wheels) {
        wheel.rotation.y = steers ? -pose.st * 1.6 : 0;
        wheel.position.y = WHEEL.radius + drop;
        spin.rotation.x = -pose.dist / WHEEL.radius;
      }
      root.updateMatrixWorld(true);
    },
  };
}

// The parts of 'car' or 'wheel', without the start numbers of the kit's other cars.
const partsOf = (parts, group) => Object.keys(parts)
  .map((key) => ({ key, group: key.split('_')[0], name: key.split('_')[1] }))
  .filter((p) => p.group === group && (!isNumber(p.name) || p.name === START_NUMBER));

export function createCar(parts) {
  const materials = {};
  const meshesOf = (group) => partsOf(parts, group).map(({ key, name }) => {
    const kind = isNumber(name) ? 'number' : name;
    materials[kind] ??= partMaterial(kind);
    const mesh = new THREE.Mesh(parts[key], materials[kind]);
    mesh.castShadow = kind !== 'glass';
    mesh.receiveShadow = true;
    return mesh;
  });
  return {
    ...assemble(meshesOf('car'), () => meshesOf('wheel')),
    updateEffects() {
      const n = uniforms.n.value;
      for (const material of Object.values(materials)) {
        const { metalness = 0, clearcoat = 0, reflect = 1 } = material.userData.part;
        material.metalness = n[FX.roughness] ? metalness : 0;
        material.clearcoat = n[FX.roughness] ? clearcoat : 0;
        material.envMapIntensity = n[FX.roughness] && !n[FX.sky] ? reflect : 1;
      }
    },
  };
}

// The see-through car of your best run. First only its depth is drawn, so its insides do not show through.
export function createGhost(parts) {
  const shell = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { strength: { value: 0 } },
    vertexShader: `
      varying vec3 side, toC;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        side = mat3(modelMatrix) * normal;
        toC = cameraPosition - w.xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float strength;
      varying vec3 side, toC;
      void main() {
        float edge = pow(1.0 - abs(dot(normalize(side), normalize(toC))), 2.0);
        gl_FragColor = vec4(mix(vec3(0.05, 0.9, 3.2), vec3(0.8, 3.4, 7.0), edge), strength * (0.45 + 0.5 * edge));
      }`,
  });
  // pushed back a little, or rounding would make the second drawing lose against the first
  const depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 8 });
  const merged = (group) => mergeGeometries(partsOf(parts, group).map(({ key }) => {
    const plain = new THREE.BufferGeometry(), whole = parts[key].index ? parts[key].toNonIndexed() : parts[key];
    for (const name of ['position', 'normal']) plain.setAttribute(name, whole.getAttribute(name));
    return plain;
  }));
  const twice = (geometry) => [depthOnly, shell].map((material, i) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = 1 + i;
    return mesh;
  });
  const wheel = merged('wheel');
  const car = assemble(twice(merged('car')), () => twice(wheel));
  return {
    ...car,
    // strength = 0 (gone) to 1
    show(strength) {
      shell.uniforms.strength.value = strength;
      car.root.visible = strength > 0.02;
      return car.root.visible;
    },
  };
}
