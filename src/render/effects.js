// The passes after the 3D picture: shade in gaps, light in fog, motion blur, and the film look.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { CAR_COUNT, FX, uniforms } from './uniforms.js';
import noise from './glsl/fx-noise.glsl?raw';
import zone from './glsl/zone.glsl?raw';
import position from './glsl/fx-position.glsl?raw';
import shadeCode from './glsl/fx-shade.glsl?raw';
import blurCode from './glsl/fx-blur.glsl?raw';
import beamsCode from './glsl/fx-beams.glsl?raw';
import mixCode from './glsl/fx-mix.glsl?raw';
import motionCode from './glsl/fx-motion.glsl?raw';
import brightCode from './glsl/fx-bright.glsl?raw';
import filmCode from './glsl/fx-film.glsl?raw';

const VERTEX = 'varying vec2 uv_; void main() { uv_ = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const LAMPS = 2; // the ghost drives without lights

export function createEffects(renderer, width, height) {
  const targets = [], materials = [];
  const target = (w, h, options = {}) => {
    const t = new THREE.WebGLRenderTarget(Math.ceil(w), Math.ceil(h), { type: THREE.HalfFloatType, depthBuffer: false, ...options });
    targets.push(t);
    return t;
  };
  const pass = (code, values) => {
    const material = new THREE.ShaderMaterial({
      uniforms: values, vertexShader: VERTEX, fragmentShader: `varying vec2 uv_;\n${code.join('\n')}`, depthTest: false, depthWrite: false,
    });
    materials.push(material);
    const quad = new FullScreenQuad(material);
    return {
      uniforms: values,
      draw(to) { renderer.setRenderTarget(to); quad.render(renderer); },
    };
  };

  const scene = target(width, height, { depthBuffer: true });
  scene.depthTexture = new THREE.DepthTexture(width, height, THREE.UnsignedIntType);
  const shade = [target(width / 2, height / 2), target(width / 2, height / 2)];
  const beams = [target(width / 2, height / 2), target(width / 2, height / 2)];
  const mixed = target(width, height);
  const moved = target(width, height);
  const glow = [2, 4, 8, 16, 32].map((k) => [target(width / k, height / k), target(width / k, height / k)]);

  // the camera, now and one picture ago
  const view = {
    tD: { value: scene.depthTexture },
    iVP: { value: new THREE.Matrix4() }, VP: { value: new THREE.Matrix4() }, pVP: { value: new THREE.Matrix4() },
    eye: { value: new THREE.Vector3() },
  };
  const px = { value: new THREE.Vector2(1 / width, 1 / height) };
  const fr = { value: 1 }; // changes the dither pattern
  const matrices = () => ({ value: Array.from({ length: CAR_COUNT }, () => new THREE.Matrix4()) });
  const vectors = () => ({ value: Array.from({ length: LAMPS }, () => new THREE.Vector4()) });

  const shadePass = pass([noise, position, shadeCode], {
    ...view, iVP: { value: new THREE.Matrix4() }, eye: { value: new THREE.Vector3() }, // this one works in camera space
    px, fr, k: { value: height }, nw: { value: 1 },
  });
  const blurPass = pass([blurCode], { t: { value: null }, d: { value: new THREE.Vector2() }, sharp: { value: 1 } });
  const beamsPass = pass([noise, zone, position, beamsCode], {
    tZone: uniforms.tZone, zoneBox: uniforms.zoneBox,
    ...view, fr, sunD: uniforms.sunD, sunC: uniforms.sunC,
    lp: vectors(), ld: vectors(), // lamps: place + strength, direction
    gy: { value: 0 }, // height of the ground
    hasS: { value: 0 }, SM: { value: new THREE.Matrix4() }, sh: { value: null }, // the sun's shadow map
  });
  const mixPass = pass([position, mixCode], {
    ...view, cars: uniforms.cars, n: uniforms.n, me: { value: new THREE.Vector3() },
    t: { value: scene.texture }, a: { value: shade[0].texture }, v: { value: beams[0].texture },
  });
  const motionPass = pass([noise, position, motionCode], {
    ...view, fr, n: uniforms.n, cars: uniforms.cars, cwp: matrices(), // cwp = where each car was
    t: { value: mixed.texture }, amt: { value: 0.45 },
  });
  const brightPass = pass([brightCode], { t: { value: null }, th: { value: 0 } });
  const filmPass = pass([noise, filmCode], {
    t: { value: null }, n: uniforms.n, px, seed: { value: 0 }, ex: { value: 1 },
    ...Object.fromEntries(glow.map(([g], i) => [`b${i}`, { value: g.texture }])),
  });

  // blurs across, then down; the result ends up where it started
  function blur([a, b], reach, keepEdges) {
    const u = blurPass.uniforms;
    u.sharp.value = keepEdges ? 1 : 0;
    u.t.value = a.texture;
    u.d.value.set(reach / a.width, 0);
    blurPass.draw(b);
    u.t.value = b.texture;
    u.d.value.set(0, reach / a.height);
    blurPass.draw(a);
  }

  return {
    scene, view,
    shade: shadePass.uniforms, beams: beamsPass.uniforms, mix: mixPass.uniforms, motion: motionPass.uniforms, film: filmPass.uniforms,
    // draws the finished picture on the canvas; `scene` must hold the 3D picture
    run() {
      const n = uniforms.n.value;
      if (n[FX.shade]) { shadePass.draw(shade[0]); blur(shade, 1, true); }
      if (n[FX.beams]) { beamsPass.draw(beams[0]); blur(beams, 1.3, false); }
      mixPass.draw(mixed);
      if (n[FX.motionBlur]) motionPass.draw(moved);
      const picture = n[FX.motionBlur] ? moved : mixed;
      if (n[FX.film]) {
        let source = picture;
        glow.forEach((pair, i) => {
          brightPass.uniforms.t.value = source.texture;
          brightPass.uniforms.th.value = i ? 0 : 1.7;
          brightPass.draw(pair[0]);
          blur(pair, 1.2, false);
          source = pair[0];
        });
      }
      filmPass.uniforms.t.value = picture.texture;
      filmPass.draw(null);
    },
    dispose() {
      scene.depthTexture.dispose();
      targets.forEach((t) => t.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
