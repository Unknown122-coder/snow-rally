// The mirror in the ice: the same world, drawn from a camera under the lake.
import * as THREE from 'three';
import { LAKE } from '../core/road.js';
import { uniforms } from './uniforms.js';

// from -1..1 to 0..1, to read the picture
const TO_TEXTURE = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

export function createMirror(renderer, scene, lake) {
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  uniforms.tRefl.value = target.texture;
  const camera = new THREE.PerspectiveCamera();
  const look = new THREE.Vector3(), up = new THREE.Vector3(), plane = new THREE.Plane(), clip = new THREE.Vector4(), corner = new THREE.Vector4();

  return {
    setSize(width, height) { target.setSize(Math.ceil(width / 2), Math.ceil(height / 2)); },
    draw(main) {
      const eye = main.position;
      main.getWorldDirection(look);
      up.set(0, 1, 0).applyQuaternion(main.quaternion);
      camera.position.set(eye.x, 2 * LAKE.y - eye.y, eye.z);
      camera.up.set(-up.x, up.y, -up.z);
      camera.lookAt(eye.x + look.x, 2 * LAKE.y - (eye.y + look.y), eye.z + look.z);
      camera.near = main.near;
      camera.far = main.far;
      camera.updateMatrixWorld();
      camera.projectionMatrix.copy(main.projectionMatrix);
      uniforms.RM.value.copy(TO_TEXTURE).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);

      // tilt the near plane so it lies in the ice: nothing below the lake gets into the picture
      plane.setFromNormalAndCoplanarPoint(up.set(0, 1, 0), look.set(0, LAKE.y + 0.01, 0)).applyMatrix4(camera.matrixWorldInverse);
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const e = camera.projectionMatrix.elements;
      corner.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
      clip.multiplyScalar(2 / clip.dot(corner));
      e[2] = clip.x;
      e[6] = clip.y;
      e[10] = clip.z + 1;
      e[14] = clip.w;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();

      lake.visible = false;
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, camera);
      lake.visible = true;
    },
  };
}
