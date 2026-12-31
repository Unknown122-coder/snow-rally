// Snow thrown up by the wheels. There is no list of flying flakes that has to be updated:
// every flake is a formula of its birth, which is a moment on the path the car has already driven.
import * as THREE from 'three';
import { hash } from '../core/noise.js';
import { WHEEL } from './car.js';
import { uniforms } from './uniforms.js';
import vertexShader from './glsl/spray-vertex.glsl?raw';
import fragmentShader from './glsl/spray.glsl?raw';

const MAX_FLAKES = 16000, MAX_BALLS = 700;
const DENSITY = 0.32; // share of the flakes the kit's film used
const MEMORY = 4; // seconds of path the race remembers; every life below is shorter

const POWDER = 0, FLAKE = 1, LUMP = 2;
// rate = born per second and wheel, life in seconds, drag = how fast air stops it, fall = how fast it drops
const KINDS = {
  [POWDER]: { rate: 330, life: 0.85, drag: 3.4, fall: 1.9, keep: [0.62, 0.22], up: [0.6, 2.6, 1.6], spread: 2.6 },
  [FLAKE]: { rate: 1150, life: 0.6, drag: 1.3, fall: 9.8, keep: [0.5, 0.32], up: [0.8, 5.2, 1.9], spread: 4.2 },
  [LUMP]: { rate: 120, life: 0.62, drag: 0.5, fall: 9.8, keep: [0.45, 0.35], up: [1.2, 4.0, 1.4], spread: 2.6 },
};
const BALL = 9; // the simple version, for when the "Particles" switch is off

const sizeOf = (kind, age, r, rear, far) => {
  if (kind === POWDER) return (0.14 + 1.05 * age + 0.14 * r(6)) * (rear ? 1 : 0.7) * Math.sqrt(far);
  if (kind === FLAKE) return (0.012 + 0.034 * r(6) ** 3) * Math.min(2.4, far);
  return (0.018 + 0.075 * r(6) ** 4) * Math.min(2, far);
};
const opacityOf = (kind, seconds, age, r, rear) => {
  if (kind === POWDER) return Math.min(1, seconds / 0.03) * (1 - age) ** 1.2 * (rear ? 0.62 : 0.25) * (0.5 + 0.8 * r(8));
  return kind === FLAKE ? 0.95 * (1 - age ** 4) : 1;
};

export function createSpray(lake) {
  const quad = new THREE.PlaneGeometry(1, 1);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = quad.index;
  geometry.setAttribute('position', quad.attributes.position);
  geometry.setAttribute('uv', quad.attributes.uv);
  const buffer = (size) => new THREE.InstancedBufferAttribute(new Float32Array(MAX_FLAKES * size), size).setUsage(THREE.DynamicDrawUsage);
  const a = buffer(4), b = buffer(4), c = buffer(3); // place + size, opacity + turn + random + kind, speed
  geometry.setAttribute('a', a);
  geometry.setAttribute('b', b);
  geometry.setAttribute('c', c);

  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, vertexShader, fragmentShader,
    uniforms: {
      sunD: uniforms.sunD, sunC: uniforms.sunC, n: uniforms.n,
      dim: { value: 1 }, // darker in the forest
      lampP: { value: new THREE.Vector3() }, lampD: { value: new THREE.Vector3(0, 0, -1) }, lampK: { value: 0 }, // our headlight
    },
  });
  const flakes = new THREE.Mesh(geometry, material);
  flakes.frustumCulled = false;
  flakes.renderOrder = 10;

  const balls = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 3), new THREE.MeshStandardMaterial({ color: '#f4f8ff', roughness: 0.9 }), MAX_BALLS);
  balls.frustumCulled = false;
  const object = new THREE.Group();
  object.add(flakes, balls);

  const matrix = new THREE.Matrix4();
  let list = [], ballList = [], eye;

  function addFlake(kind, r, seconds, x0, y0, z0, vx, vy, vz, size, opacity, carVx, carVz) {
    const { drag, fall } = KINDS[kind];
    const slowed = Math.exp(-drag * seconds);
    const way = (1 - slowed) / drag;
    const y = y0 + vy * way - 0.5 * fall * seconds * seconds;
    if (y < y0 - 0.12) return; // landed
    const x = x0 + vx * way, z = z0 + vz * way;
    const distance = (x - eye.x) ** 2 + (y - eye.y) ** 2 + (z - eye.z) ** 2;
    if (distance < 2.2) return; // not in the lens
    const turn = r(7) * 6.28 + seconds * (kind === LUMP ? 14 : 2) * (r(8) - 0.5);
    list.push([distance, x, y, z, size, opacity, turn, r(5), kind, vx * slowed - carVx * 0.85, vy * slowed - fall * seconds, vz * slowed - carVz * 0.85]);
  }

  // Everything one wheel has thrown and that is still in the air.
  function fromWheel(poseAt, car, wheel, kind, time, far, carVx, carVz) {
    const simple = kind === BALL;
    const rule = simple ? { rate: 24 / Math.sqrt(far), life: 0.7, keep: [0.45, 0.35], up: [1.2, 4.0, 1.4], spread: 2.6 } : { ...KINDS[kind], rate: KINDS[kind].rate / far };
    const rear = wheel < 2, side = wheel % 2 ? -1 : 1;
    const rate = rule.rate * DENSITY * (rear ? 1 : 0.45);
    const newest = Math.floor(time * rate);
    for (let i = newest - Math.floor(rule.life * rate); i <= newest; i++) {
      const id = i * 7 + wheel * 3 + car * 1009 + kind * 511;
      const r = (q) => hash(id * 1.37 + q * 17.7);
      const born = (i + 0.3 * r(9)) / rate;
      const seconds = time - born;
      if (seconds < 0 || seconds > Math.min(rule.life, MEMORY)) continue;
      const p = poseAt(car, born);
      if (p.y - p.gy > 0.1) continue; // in the air
      if (lake && p.s > lake.from && p.s < lake.to && r(12) > 0.35) continue; // little snow on ice

      const fx = Math.sin(p.h), fz = -Math.cos(p.h), rx = Math.cos(p.h), rz = Math.sin(p.h);
      const across = side * WHEEL.side + (r(1) - 0.5) * 0.24, back = rear ? WHEEL.rear : WHEEL.front;
      const x0 = p.x - fx * back + rx * across, z0 = p.z - fz * back + rz * across, y0 = p.gy - 0.02;
      const age = seconds / rule.life;
      const along = p.v * (rule.keep[0] + rule.keep[1] * r(2));
      const up = rule.up[0] + rule.up[1] * r(3) ** rule.up[2];
      const slide = Math.sign(p.sl) * Math.min(1, Math.abs(p.sl) * 7);
      const out = (r(4) - 0.5) * rule.spread + side * 0.8 - slide * 8 * r(5);
      const vx = fx * along + rx * out, vz = fz * along + rz * out;

      if (simple) {
        const way = (1 - Math.exp(-1.2 * seconds)) / 1.2;
        const x = x0 + vx * way, z = z0 + vz * way;
        if (Math.hypot(x - eye.x, z - eye.z) < 4.6) continue;
        ballList.push([x, y0 + 0.1 + up * 1.6 * way - 4.9 * seconds * seconds, z, 0.05 + 0.13 * r(6) * (0.5 + age)]);
      } else {
        addFlake(kind, r, seconds, x0, y0 + 0.04, z0, vx, up, vz, sizeOf(kind, age, r, rear, far), opacityOf(kind, seconds, age, r, rear), carVx, carVz);
      }
    }
  }

  // The burst when a car lands after a jump.
  function fromLanding(poseAt, [when, car, hard], time, far, carVx, carVz) {
    const seconds = time - when;
    if (seconds < 0 || seconds > 1.1) return;
    const p = poseAt(car, when);
    const fx = Math.sin(p.h), fz = -Math.cos(p.h), rx = Math.cos(p.h), rz = Math.sin(p.h);
    const count = Math.floor((900 * DENSITY * Math.min(1, hard / 5)) / far);
    for (let i = 0; i < count; i++) {
      const id = i * 13 + when * 7919 + car;
      const r = (q) => hash(id * 1.71 + q * 13.3);
      const life = 0.55 + 0.5 * r(1);
      if (seconds > life) continue;
      const kind = i % 9 < 2 ? POWDER : i % 9 < 7 ? FLAKE : LUMP;
      const angle = r(2) * 6.28, burst = 2 + 5 * r(3), along = p.v * (0.6 + 0.3 * r(4)), age = seconds / life;
      const across = (i % 2 ? 1 : -1) * WHEEL.side, back = i % 4 < 2 ? WHEEL.rear : WHEEL.front;
      const size = kind === POWDER ? 0.3 + 1.5 * age : kind === FLAKE ? 0.014 + 0.04 * r(5) ** 3 : 0.02 + 0.09 * r(5) ** 3;
      addFlake(kind, r, seconds, p.x - fx * back + rx * across, p.gy + 0.03, p.z - fz * back + rz * across,
        fx * along + Math.cos(angle) * burst, 1 + 4.5 * r(6) ** 1.5, fz * along + Math.sin(angle) * burst,
        size, kind === POWDER ? 0.6 * (1 - age) : 0.95, carVx, carVz);
    }
  }

  return {
    object, uniforms: material.uniforms,
    // real = the full snow, otherwise simple white balls
    update({ poseAt, cars, time, landings, camera, look, real }) {
      flakes.visible = real;
      balls.visible = !real;
      list = [];
      ballList = [];
      eye = camera;
      for (let car = 0; car < cars; car++) {
        const now = poseAt(car, time);
        if ((now.x - camera.x) * look.x + (now.z - camera.z) * look.z < -6) continue; // behind us
        const far = Math.max(1, Math.hypot(now.x - camera.x, now.z - camera.z) / 14);
        const vx = Math.sin(now.h) * now.v, vz = -Math.cos(now.h) * now.v;
        for (let wheel = 0; wheel < 4; wheel++) {
          for (const kind of real ? [POWDER, FLAKE, LUMP] : [BALL]) fromWheel(poseAt, car, wheel, kind, time, far, vx, vz);
        }
        if (real) for (const landing of landings) if (landing[1] === car) fromLanding(poseAt, landing, time, far, vx, vz);
      }

      if (real) {
        list.sort((p, q) => q[0] - p[0]); // far ones first
        const count = Math.min(MAX_FLAKES, list.length), skip = list.length - count;
        for (let i = 0; i < count; i++) {
          const f = list[i + skip];
          a.setXYZW(i, f[1], f[2], f[3], f[4]);
          b.setXYZW(i, f[5], f[6], f[7], f[8]);
          c.setXYZ(i, f[9], f[10], f[11]);
        }
        geometry.instanceCount = count;
        for (const attribute of [a, b, c]) {
          attribute.clearUpdateRanges();
          attribute.addUpdateRange(0, count * attribute.itemSize);
          attribute.needsUpdate = true;
        }
      } else {
        balls.count = Math.min(MAX_BALLS, ballList.length);
        for (let i = 0; i < balls.count; i++) {
          const [x, y, z, size] = ballList[i];
          balls.setMatrixAt(i, matrix.makeScale(size, size, size).setPosition(x, y, z));
        }
        balls.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
