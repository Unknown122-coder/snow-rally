// The forest: near trees in full, far trees as flat pictures of the near ones.
// Trees are grouped in squares, so whole groups can be left out.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TREES } from '../core/scenery.js';
import { dress } from './material.js';
import { loadTexture } from './assets.js';
import { spruceGeometry } from './spruce.js';
import needlesCode from './glsl/needles.glsl?raw';
import barkCode from './glsl/bark.glsl?raw';
import farTreeCode from './glsl/far-tree.glsl?raw';

const TILE = 80; // near trees are switched between full and flat in squares of this size
const FAR_TILE = 320;
const KINDS = TREES.map(({ height, slim }, i) => ({ height, geometry: spruceGeometry(i + 1, height, slim) }));

const UP = new THREE.Vector3(0, 1, 0);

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

export async function createForest(renderer, trees) {
  const { near, far: distant } = trees;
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

  const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), size = new THREE.Vector3(), at = new THREE.Vector3();
  const instances = (geometry, material, trees, matrixOf) => {
    const mesh = new THREE.InstancedMesh(geometry, material, trees.length);
    trees.forEach((tree, i) => mesh.setMatrixAt(i, matrixOf(tree)));
    mesh.computeBoundingSphere();
    return mesh;
  };
  const treeMatrix = (t) => matrix.compose(at.copy(t.position), turn.setFromAxisAngle(UP, t.turn), size.set(t.scale, t.scale * (0.92 + 0.2 * t.tall), t.scale));
  const coneMatrix = (t) => matrix.compose(at.copy(t.position), turn.identity(), size.setScalar(t.scale));
  const cardMatrix = (t) => {
    at.copy(t.position).y -= 0.3;
    return matrix.compose(at, turn.identity(), size.setScalar(t.scale));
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
