// The forest: where trees stand, near trees in full, far trees as flat pictures of the near ones.
// Trees are grouped in squares, so whole groups can be left out.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, smooth } from '../core/math.js';
import { fbm, seededRandom } from '../core/noise.js';
import { dress } from './material.js';
import { loadTexture } from './assets.js';
import { spruceGeometry } from './spruce.js';
import needlesCode from './glsl/needles.glsl?raw';
import barkCode from './glsl/bark.glsl?raw';
import farTreeCode from './glsl/far-tree.glsl?raw';

const TILE = 80; // near trees are switched between full and flat in squares of this size
const FAR_TILE = 320;
const NEAR_WIDTH = 62; // metres from the road; beyond that a tree is always a picture
const KINDS = [[11, 0.25], [15.5, 0.185], [7.5, 0.29], [13, 0.225], [17, 0.165], [9, 0.215]].map(([height, slim], i) => ({
  height, slim, geometry: spruceGeometry(i + 1, height, slim),
}));

const UP = new THREE.Vector3(0, 1, 0);

// Decides where every tree stands. sun = direction to the sun. Returns { near, far }, two lists of trees
function plant(stage, sun) {
  const { track, lake, zone } = stage;
  const random = seededRandom(4242), near = [], far = [];
  const stand = (s, d) => { // null if this spot belongs to another part of the road
    const p = track.point(s, d), at = stage.locate(p.x, p.z);
    if (Math.abs(at.d) < Math.abs(d) - 1) return null;
    return new THREE.Vector3(p.x, stage.ground(p.x, p.z, at.s, at.d), p.z);
  };
  const onLake = (d, s, room) => { const p = track.point(s, d); return !!lake && lake.inside(p.x, p.z) > -room; };
  const sunSide = (s) => { const h = track.heading(s); return Math.cos(h) * sun.x + Math.sin(h) * sun.z > 0 ? 1 : -1; };

  for (let i = 0; i < 71 * track.length; i++) {
    const s = random() * track.length;
    const side = random() < 0.5 ? -1 : 1;
    const sunny = side === sunSide(s);
    const avenue = zone('avenue', s, 10);
    const thick = Math.max(zone('pines', s), zone('dark', s, 20), zone('avenue', s) * (sunny ? 0 : 0.6));
    const bare = Math.max(
      zone('view', s, 20), zone('open', s, 20) * 0.6, zone('banks', s, 16) * (sunny ? 1 : 0.5),
      sunny ? avenue : 0, zone('last', s, 24) * 0.72);
    const a = 5.7 - thick + random() ** 1.7 * 250; // metres from the middle of the road
    const chance = random();
    const kind = Math.floor(random() * 6);
    const scale = 0.62 + 0.72 * random();
    const turn = random();
    const tall = random();
    if (chance > (a < 60 ? 0.38 : 0.75)) continue; // could never stand, whatever the place

    const spot = track.point(s, side * a);
    let density = smooth(fbm(spot.x * 0.022 + 9, -spot.z * 0.022, 3), 0.4, 0.56) * smooth(a, 5.2, 12) + smooth(a, 40, 90) * 0.6;
    density = lerp(density, 1, thick * (1 - smooth(a, 40, 70)));
    const clearing = sunny ? smooth(a, 45 + 60 * avenue, 110 + 60 * avenue) : smooth(a, 45, 110);
    density *= 1 - bare * (1 - clearing);
    density *= clamp(1 - side * a * track.K[Math.floor(s)]); // less room on the inside of a corner
    if (chance > density * (a < 60 ? 0.22 + 0.16 * thick : 0.75)) continue;
    if (a < 3.9 + KINDS[kind].height * KINDS[kind].slim * scale * 0.92) continue; // branches stay off the road
    if (onLake(side * a, s, 7)) continue;
    const position = stand(s, side * a);
    if (!position) continue;
    if (a < NEAR_WIDTH) near.push({ position, scale, turn: turn * 6.28, tall, kind });
    else far.push({ position, scale: scale * (0.9 + 0.3 * turn), tall, kind });
  }

  // a loose row on the sun side, for long shadows across the road
  for (const [from, to] of stage.zones.avenue ?? []) {
    for (let s = Math.max(0, from - 8), i = 0; s < to; s += 8 + 7 * random(), i++) {
      const kind = [1, 4, 3][i % 3];
      const scale = 0.62 + 0.3 * random();
      const d = sunSide(s) * (5.2 + KINDS[kind].height * KINDS[kind].slim * scale * 0.6 + 2.4 * random());
      const position = onLake(d, s, 3) ? null : stand(s, d);
      if (position) near.push({ position, scale, turn: random() * 6.28, tall: random(), kind });
    }
  }
  return { near, far };
}

const byTile = (list, size) => [...Map.groupBy(list, (t) => `${Math.floor(t.position.x / size)},${Math.floor(t.position.z / size)}`).entries()]
  .map(([key, trees]) => ({ trees, center: key.split(',').map((n) => (Number(n) + 0.5) * size) }));

async function nearMaterials() {
  const [map, normalMap] = await Promise.all([
    loadTexture('branch_c.webp', { color: true, repeat: false }),
    loadTexture('branch_n.webp', { repeat: false }),
  ]);
  const needles = dress(
    new THREE.MeshStandardMaterial({ map, normalMap, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.85, envMapIntensity: 0.8 }), {
      key: 'needle', varyings: 'varying float vH;', vertex: 'vH = transformed.y;', fragment: needlesCode,
      patch(shader) { // small pictures of branches lose their thin parts; this keeps far trees from going bald
        shader.fragmentShader = shader.fragmentShader.replace('#include <alphatest_fragment>', `
          vec2 dx = dFdx(vMapUv) * vec2(2048.0, 1024.0), dy = dFdy(vMapUv) * vec2(2048.0, 1024.0);
          float mip = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
          diffuseColor.a *= 1.0 + mip * 0.34;
          #include <alphatest_fragment>`);
      },
    });
  const bark = dress(new THREE.MeshStandardMaterial({ color: '#4a3a2e', roughness: 0.95 }), {
    key: 'bark', varyings: 'varying float vH;', vertex: 'vH = transformed.y;', fragment: barkCode,
  });
  return { needles, bark };
}

// Takes one picture of every kind of tree, side by side.
function photographTrees(renderer, needles) {
  const W = 256, H = 512;
  const target = new THREE.WebGLRenderTarget(W * KINDS.length, H, { samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const camera = new THREE.OrthographicCamera(-4.5, 4.5, 18, 0, 0.1, 60);
  camera.position.z = 30;
  const material = new THREE.MeshBasicMaterial({ map: needles.map, alphaTest: 0.35, side: THREE.DoubleSide });
  const oldTarget = renderer.getRenderTarget(), oldColor = renderer.getClearColor(new THREE.Color()), oldAlpha = renderer.getClearAlpha();

  renderer.setRenderTarget(target);
  renderer.setClearColor(0x1c261d, 0);
  renderer.clear();
  target.scissorTest = true;
  KINDS.forEach((kind, i) => {
    const scene = new THREE.Scene();
    scene.add(new THREE.Mesh(kind.geometry, material));
    target.viewport.set(i * W, 0, W, H);
    target.scissor.set(i * W, 0, W, H);
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
  });
  target.scissorTest = false;
  target.viewport.set(0, 0, W * KINDS.length, H);
  renderer.setRenderTarget(oldTarget);
  renderer.setClearColor(oldColor, oldAlpha);
  return target.texture;
}

function farMaterial(map) {
  return dress(new THREE.MeshStandardMaterial({ map, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.9 }), {
    key: 'farwood', vertexHead: 'attribute vec2 card;', fragment: farTreeCode, // card = kind of tree, 1 or -1 to mirror it
    vertex: `
      vec2 toCamera = normalize(cameraPosition.xz - instanceMatrix[3].xz);
      transformed = vec3(toCamera.y * position.x * card.y, position.y, -toCamera.x * position.x * card.y);`,
    patch(shader) {
      shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv.x = (vMapUv.x + card.x) / 6.0;');
    },
  });
}

export async function createForest(renderer, stage, sun) {
  const { near, far: distant } = plant(stage, sun);
  const { needles, bark } = await nearMaterials();
  const far = farMaterial(photographTrees(renderer, needles));

  // simple shapes: they are the forest when "Procedural noise" is off, and cast the shadows when it is on
  const toyGreen = new THREE.MeshStandardMaterial({ color: '#3f9b63', roughness: 0.9, flatShading: true });
  const toyBrown = new THREE.MeshStandardMaterial({ color: '#8a5a3a', roughness: 0.9, flatShading: true });
  const shadowOnly = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const shapes = KINDS.map(({ height: h }) => ({
    trunk: new THREE.CylinderGeometry(0.003 * h, 0.016 * h, h * 0.97, 9, 1).translate(0, h * 0.485 - 0.2, 0),
    cones: mergeGeometries([0, 1, 2].map((i) => new THREE.ConeGeometry(h * (0.23 - 0.05 * i), h * 0.42, 9).translate(0, h * (0.34 + 0.23 * i), 0))),
    stem: new THREE.CylinderGeometry(0.16, 0.2, h * 0.2, 7).translate(0, h * 0.08, 0),
  }));
  const farCone = new THREE.ConeGeometry(2.6, 11, 7).translate(0, 5.6, 0);
  const cardGeometry = new THREE.PlaneGeometry(9, 18).translate(0, 9, 0);

  const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), size = new THREE.Vector3();
  const instances = (geometry, material, trees, matrixOf) => {
    const mesh = new THREE.InstancedMesh(geometry, material, trees.length);
    trees.forEach((tree, i) => mesh.setMatrixAt(i, matrixOf(tree)));
    mesh.computeBoundingSphere();
    return mesh;
  };
  const treeMatrix = (t) => matrix.compose(t.position, turn.setFromAxisAngle(UP, t.turn), size.set(t.scale, t.scale * (0.92 + 0.2 * t.tall), t.scale));
  const coneMatrix = (t) => matrix.compose(t.position, turn.identity(), size.setScalar(t.scale));
  const cardMatrix = (t) => {
    const p = t.position.clone();
    p.y -= 0.3;
    return matrix.compose(p, turn.identity(), size.setScalar(t.scale));
  };
  const cards = (trees) => {
    const geometry = cardGeometry.clone();
    geometry.setAttribute('card', new THREE.InstancedBufferAttribute(Float32Array.from(trees.flatMap((t) => [t.kind, t.tall > 0.5 ? 1 : -1])), 2));
    return instances(geometry, far, trees, cardMatrix);
  };

  const real = new THREE.Group(), toy = new THREE.Group();
  for (const { trees } of byTile(distant, FAR_TILE)) {
    real.add(cards(trees));
    toy.add(instances(farCone, toyGreen, trees, coneMatrix));
  }
  const tiles = byTile(near, TILE).map(({ trees: all, center }) => {
    const full = new THREE.Group();
    KINDS.forEach((kind, k) => {
      const trees = all.filter((t) => t.kind === k), shape = shapes[k];
      if (!trees.length) return;
      const crown = instances(kind.geometry, needles, trees, treeMatrix);
      const trunk = instances(shape.trunk, bark, trees, treeMatrix);
      crown.receiveShadow = trunk.receiveShadow = trunk.castShadow = true;
      full.add(crown, trunk);
      const shadow = instances(shape.cones, shadowOnly, trees, treeMatrix);
      shadow.castShadow = true;
      full.add(shadow);
      toy.add(instances(shape.cones, toyGreen, trees, treeMatrix));
      toy.add(instances(shape.stem, toyBrown, trees, treeMatrix));
    });
    const flat = cards(all);
    real.add(full, flat);
    return { full, flat, center };
  });

  const object = new THREE.Group();
  object.add(real, toy);
  return {
    object, real, toy,
    // full trees within `reach` metres, pictures beyond
    update(camera, reach) {
      for (const { full, flat, center } of tiles) {
        full.visible = Math.hypot(center[0] - camera.x, center[1] - camera.z) < reach;
        flat.visible = !full.visible;
      }
    },
  };
}
