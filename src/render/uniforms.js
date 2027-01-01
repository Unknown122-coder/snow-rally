// Values that all shaders share. The short names are the ones used inside the .glsl files.
import * as THREE from 'three';

const vec = (x, y, z) => ({ value: new THREE.Vector3(x, y, z) });

export const CAR_COUNT = 2; // yours and the ghost

export const uniforms = {
  n: { value: new Float32Array(13) }, // the twelve effects, 0 or 1. n[0] is not used
  wa: { value: 0.7 }, // how dark the inside of the forest is
  sunD: vec(0, 1, 0), // direction to the sun
  sunC: vec(1, 1, 1), // its colour and strength
  cars: { value: Array.from({ length: CAR_COUNT }, () => new THREE.Matrix4()) }, // from world to inside each car
  hazeA: vec(0.42, 0.56, 0.8), // haze away from the sun
  hazeB: vec(1.55, 1.22, 1.02), // and near it
  haze: { value: 1 },
  time: { value: 0 },
  night: { value: 0 }, // 1 in the dark forest
  tZone: { value: null }, // see zone-map.js
  zoneBox: { value: new THREE.Vector4() },
  landBox: { value: new THREE.Vector4() }, // x and z where the stage's own ground begins and ends
  tRefl: { value: null }, // the mirror picture
  RM: { value: new THREE.Matrix4() }, // where to read it
  // textures, filled by loadSurfaceTextures
  tSnow: { value: null }, tTrackN: { value: null }, tTrackM: { value: null },
  tRockC: { value: null }, tRockN: { value: null }, tIce: { value: null }, tMount: { value: null },
};

export const EFFECTS = [
  'Procedural noise', 'Normal maps', 'Roughness map', 'Ambient occlusion', 'HDRI sky', 'Soft shadows',
  'Planar reflection', 'Subsurface scattering', 'Particles', 'Volumetric light', 'Motion blur', 'Color grade',
];
// Places in uniforms.n
export const FX = { noise: 1, normals: 2, roughness: 3, shade: 4, sky: 5, shadows: 6, mirror: 7, glow: 8, spray: 9, beams: 10, motionBlur: 11, film: 12 };
