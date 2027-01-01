// Start and finish banners, and a pair of flags at each checkpoint.
import * as THREE from 'three';
import { HALF_WIDTH } from '../core/stage.js';
import { dress } from './material.js';

const SIDE = HALF_WIDTH + 2.1, HEIGHT = 5.4;
const ORANGE = '#ff8412', BLUE = '#14233d';

function words(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const c = canvas.getContext('2d');
  c.fillStyle = ORANGE;
  c.fillRect(0, 0, 1024, 128);
  c.fillStyle = BLUE;
  c.font = '700 92px Inter, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, 512, 70);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export async function createGates(stage) {
  await document.fonts.load('700 92px Inter'); // or the banner would be painted in another typeface
  const surface = (options) => dress(new THREE.MeshStandardMaterial({ roughness: 0.7, ...options }), { key: options.map ? 'gatewords' : 'gate' });
  const pole = surface({ color: '#d9dde2' }), cloth = surface({ color: ORANGE, side: THREE.DoubleSide });
  const gates = new THREE.Group();

  // a group that stands on the road at s, looking back at you
  const gateAt = (s) => {
    const gate = new THREE.Group(), { x, z, h } = stage.track.middle(s);
    gate.position.set(x, stage.roadY(s), z);
    gate.rotation.y = -h;
    gates.add(gate);
    return gate;
  };
  const add = (gate, geometry, material, x, y) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, 0);
    mesh.castShadow = mesh.receiveShadow = true;
    gate.add(mesh);
  };

  const tall = new THREE.CylinderGeometry(0.07, 0.07, HEIGHT + 1, 10), short = new THREE.CylinderGeometry(0.04, 0.04, 3.6, 8);
  const banner = new THREE.BoxGeometry(SIDE * 2, 1.27, 0.08), flag = new THREE.BoxGeometry(0.6, 1.7, 0.02);
  // the front of a car on the start line is two metres ahead of its middle
  for (const [text, s] of [['START', stage.start + 2.2], ['FINISH', stage.finish]]) {
    const gate = gateAt(s), front = surface({ map: words(text) });
    for (const side of [-1, 1]) add(gate, tall, pole, side * SIDE, HEIGHT / 2 - 0.5);
    add(gate, banner, [cloth, cloth, cloth, cloth, front, front], 0, HEIGHT - 0.7);
  }
  for (const s of stage.checkpoints) {
    const gate = gateAt(s);
    for (const side of [-1, 1]) {
      add(gate, short, pole, side * SIDE, 1.3);
      add(gate, flag, cloth, side * (SIDE + 0.34), 2.2);
    }
  }
  return gates;
}
