// Everything you see: builds the world once, then draws one picture of it at a time.
import * as THREE from 'three';
import { smooth } from '../core/math.js';
import { FX, uniforms } from './uniforms.js';
import { loadTexture } from './assets.js';
import { createZoneMap } from './zone-map.js';
import { createTerrain } from './terrain.js';
import { createLake } from './lake.js';
import { createForest } from './forest.js';
import { createRocks } from './rocks.js';
import { createMountains } from './mountains.js';
import { createSky } from './sky.js';
import { createCar, createGhost, loadCarParts } from './car.js';
import { createGates } from './gates.js';
import { createSpray } from './spray.js';
import { createEffects } from './effects.js';
import { createMirror } from './mirror.js';


const SHADOW_MAP = 2048;
const SHADOW_BOX = { left: -75, right: 75, bottom: -16, top: 28, near: 1, far: 520 }; // metres around the car, seen from the sun
const TREE_REACH = 95, ROCK_REACH = 60; // metres in which they are drawn in full

async function loadSurfaceTextures() {
  const files = { tSnow: 'snow', tTrackN: 'track_n', tTrackM: 'track_m', tRockN: 'rock_n', tIce: 'ice', tMount: 'mount' };
  await Promise.all([
    ...Object.entries(files).map(async ([key, file]) => { uniforms[key].value = await loadTexture(`${file}.webp`); }),
    loadTexture('rock_c.webp', { color: true }).then((t) => { uniforms.tRockC.value = t; }),
  ]);
}

function createSun(SUN) {
  const sun = new THREE.DirectionalLight(new THREE.Color(1.0, 0.68, 0.44), 17.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(SHADOW_MAP, SHADOW_MAP);
  Object.assign(sun.shadow.camera, SHADOW_BOX);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05;
  sun.shadow.radius = 2.2;

  // The shadow map moves in whole dots, so shadows do not crawl.
  const across = new THREE.Vector3(0, 1, 0).cross(SUN).normalize();
  const up = SUN.clone().cross(across).normalize();
  const dotX = (SHADOW_BOX.right - SHADOW_BOX.left) / SHADOW_MAP, dotY = (SHADOW_BOX.top - SHADOW_BOX.bottom) / SHADOW_MAP;
  const snap = (p, axis, dot) => { const a = p.dot(axis); p.addScaledVector(axis, Math.round(a / dot) * dot - a); };
  return {
    light: sun,
    follow(x, y, z) {
      const p = sun.target.position.set(x, y, z);
      snap(p, across, dotX);
      snap(p, up, dotY);
      sun.position.copy(p).addScaledVector(SUN, 330);
      sun.target.updateMatrixWorld();
      sun.updateMatrixWorld();
    },
  };
}

export async function createView(canvas, stage, onProgress = () => {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.setClearColor(0, 1);
  renderer.toneMapping = THREE.NoToneMapping; // the film pass does both of these
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.info.autoReset = false;

  const scene = new THREE.Scene(), SUN = new THREE.Vector3().copy(stage.sun);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.15, 14000);
  uniforms.sunD.value.copy(SUN);
  uniforms.sunC.value.set(1.0, 0.58, 0.32).multiplyScalar(12);

  onProgress('Loading pictures');
  const [sky, mountains, carParts] = await Promise.all([createSky(renderer, stage.sunTurn), createMountains(stage), loadCarParts(), loadSurfaceTextures()]);
  scene.environmentRotation.y = Math.atan2(-SUN.z, SUN.x);
  onProgress('Shaping the snow');
  await new Promise((done) => setTimeout(done)); // let the message appear
  createZoneMap(stage);
  const terrain = createTerrain(stage);
  const lake = stage.lake && createLake(stage);
  onProgress('Planting the forest');
  await new Promise((done) => setTimeout(done));
  const forest = await createForest(renderer, stage.trees);
  const rocks = createRocks(stage.rocks);
  const spray = createSpray(stage.lake);
  const car = createCar(carParts), ghost = createGhost(carParts);
  const gates = await createGates(stage);

  // plain daylight, for when the HDRI sky is off
  const daylight = [new THREE.HemisphereLight('#ffffff', '#c9d6e8', 0.95), new THREE.DirectionalLight('#ffffff', 2.1), new THREE.DirectionalLight('#ffffff', 0.9)];
  daylight[1].position.set(-1, 0.52, 0.3);
  daylight[2].position.copy(SUN).setY(0.35);
  const sun = createSun(SUN);
  const headlights = [0, 1].map(() => new THREE.SpotLight(new THREE.Color(1.0, 0.86, 0.66), 130, 95, 0.3, 0.6, 1.5));

  scene.add(sky.dome, terrain.object, forest.object, rocks.object, mountains, spray.object, car.root, ghost.root, gates);
  scene.add(...daylight, sun.light, sun.light.target, ...headlights.flatMap((l) => [l, l.target]));

  if (lake) scene.add(lake);
  const mirror = lake && createMirror(renderer, scene, lake, stage.lake.y);
  const frustum = new THREE.Frustum(), look = new THREE.Vector3();
  const lakeInView = () => lake && lake.geometry.boundingSphere.center.distanceTo(camera.position) < stage.lake.reach + 330
    && frustum.setFromProjectionMatrix(effects.view.VP.value).intersectsObject(lake);
  let effects = null;
  let wide = true;

  function setSize(width, height) {
    renderer.setSize(width, height, false);
    effects?.dispose();
    effects = createEffects(renderer, width, height);
    mirror?.setSize(width, height);
    camera.aspect = width / height;
    wide = width > height;
  }

  // on = thirteen values, 0 or 1 (see uniforms.js)
  function applyEffects(on) {
    const n = uniforms.n.value;
    n.set(on);
    forest.real.visible = rocks.real.visible = !!n[FX.noise];
    forest.toy.visible = rocks.toy.visible = !n[FX.noise];
    scene.environment = n[FX.sky] ? sky.environment : sky.plainEnvironment;
    scene.environmentIntensity = 0.62;
    for (const light of daylight) light.visible = !n[FX.sky];
    sun.light.visible = !!n[FX.sky];
    sun.light.castShadow = !!n[FX.shadows];
    for (const light of headlights) light.visible = !!n[FX.beams];
    car.updateEffects();
  }

  function aim(shot) {
    camera.fov = wide ? shot.fov * 0.86 : shot.fov;
    camera.position.set(...shot.eye);
    camera.up.set(Math.sin(shot.roll), Math.cos(shot.roll), 0);
    camera.lookAt(...shot.target);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  const place = new THREE.Vector3(), direction = new THREE.Vector3();
  function placeLamps(night) {
    const { lp, ld } = effects.beams;
    [1, -1].forEach((side, k) => {
      place.set(side * 0.6, 0.62, -1.98).applyMatrix4(car.root.matrix);
      direction.set(side * 0.115, -0.022, -1).transformDirection(car.root.matrix);
      lp.value[k].set(place.x, place.y, place.z, 3 * (1 + 0.8 * night));
      ld.value[k].set(direction.x, direction.y, direction.z, 0.972);
      const light = headlights[k]; // the lamps also light the snow
      light.intensity = 130 * (1 + 2.2 * night);
      light.position.copy(place);
      light.target.position.copy(place).addScaledVector(direction, 20);
      light.target.updateMatrixWorld();
      if (k === 0) {
        spray.uniforms.lampP.value.copy(place);
        spray.uniforms.lampD.value.copy(direction);
      }
    });
  }

  // poseAt(time) = where your car was, ghostAt(time) = where the ghost was or null, shotAt(time) = where the camera was, dt = seconds since the last picture
  function draw({ poseAt, ghostAt, shotAt, time, dt, landings, effects: on }) {
    const { view, motion, mix, film, beams, shade } = effects;

    // one picture ago, for the motion blur
    const placeCars = (t) => {
      car.place(poseAt(t));
      const other = ghostAt(t);
      if (other) ghost.place(other);
      else ghost.root.matrix.setPosition(0, -1e4, 0);
    };
    placeCars(time - dt);
    [car, ghost].forEach((c, i) => motion.cwp.value[i].copy(c.root.matrix));
    aim(shotAt(time - dt));
    view.pVP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    motion.amt.value = (0.5 * (1 / 60)) / dt;

    placeCars(time);
    const between = place.setFromMatrixPosition(car.root.matrix).distanceTo(direction.setFromMatrixPosition(ghost.root.matrix));
    if (!ghost.show(between > 5000 ? 0 : smooth(between, 2, 7))) ghost.root.matrix.setPosition(0, -1e4, 0); // gone when it would be inside your car
    [car, ghost].forEach((c, i) => uniforms.cars.value[i].copy(c.root.matrix).invert());
    aim(shotAt(time));
    view.VP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    view.iVP.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    view.eye.value.copy(camera.position);
    shade.iVP.value.copy(camera.projectionMatrixInverse);

    const me = poseAt(time);
    const night = stage.zone('dark', me.s + 4, 24);
    camera.getWorldDirection(look).setY(0).normalize();
    uniforms.time.value = time;
    uniforms.night.value = night;
    applyEffects(on);

    terrain.update(camera.position);
    forest.update(camera.position, TREE_REACH);
    rocks.update(camera.position, ROCK_REACH);
    sun.follow(camera.position.x + look.x * 42, me.gy, camera.position.z + look.z * 42);
    placeLamps(night);

    spray.uniforms.dim.value = on[FX.sky] ? 1 - 0.62 * night : 1;
    spray.uniforms.lampK.value = on[FX.beams] * 2.2 * night;
    spray.update({ poseAt, time, landings, camera: camera.position, look, real: !!on[FX.spray] });

    beams.gy.value = me.gy;
    mix.me.value.set(me.x, me.gy, me.z);
    film.seed.value = Math.round(time * 60) % 997;
    film.ex.value = on[FX.sky] ? 0.285 * (1 + 0.85 * night) : 0.8;

    renderer.info.reset();
    renderer.shadowMap.needsUpdate = true;
    if (on[FX.mirror] && lakeInView()) mirror.draw(camera);
    renderer.setRenderTarget(effects.scene);
    renderer.clear();
    renderer.render(scene, camera);

    const map = sun.light.shadow.map;
    beams.hasS.value = on[FX.shadows] && map ? 1 : 0;
    if (map) {
      beams.sh.value = map.depthTexture;
      beams.SM.value.copy(sun.light.shadow.matrix);
    }
    effects.run();
  }

  // For the tests: draws only the ground, white on black, and counts the pixels where there is none.
  function countHoles(eye, target) {
    const size = 400, picture = new THREE.WebGLRenderTarget(size, size), bare = new THREE.Scene(), pixels = new Uint8Array(size * size * 4);
    const from = new THREE.PerspectiveCamera(50, 1, 0.5, 2000);
    from.position.set(...eye);
    from.lookAt(...target);
    from.updateMatrixWorld();
    terrain.update(from.position);
    bare.add(terrain.object);
    bare.overrideMaterial = new THREE.MeshBasicMaterial();
    renderer.setRenderTarget(picture);
    renderer.clear();
    renderer.render(bare, from);
    renderer.readRenderTargetPixels(picture, 0, 0, size, size, pixels);
    scene.add(terrain.object);
    picture.dispose();
    let holes = 0;
    for (let i = 0; i < pixels.length; i += 4) if (pixels[i] < 128) holes++;
    return holes;
  }

  return { renderer, setSize, draw, countHoles };
}
