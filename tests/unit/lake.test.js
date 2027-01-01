import { expect, test } from 'vitest';
import { createStage } from '../../src/core/stage.js';
import { createLake } from '../../src/render/lake.js';
import testStage from '../../stages/test.js';

const stage = createStage(testStage), { lake, track } = stage;
const { geometry } = createLake(stage);
const corners = geometry.attributes.position, { array: index } = geometry.index;

// the squares of the sheet, by their first corner
const squares = new Set();
for (let i = 0; i < index.length; i += 6) squares.add(`${Math.round(corners.getX(index[i]))},${Math.round(corners.getZ(index[i]))}`);
const x0 = corners.getX(0), z0 = corners.getZ(0);
const hasIce = (x, z) => squares.has(`${Math.round(x0 + Math.floor((x - x0) / 4) * 4)},${Math.round(z0 + Math.floor((z - z0) / 4) * 4)}`);

test('the car never drives under the ice', () => {
  let under = 0;
  for (let s = 0; s <= track.length; s += 0.5) {
    for (let d = -12; d <= 12; d += 0.5) {
      const { x, z } = track.point(s, d);
      if (hasIce(x, z)) under = Math.max(under, lake.y - stage.surface(x, z, s, d));
    }
  }
  expect(under).toBeLessThan(0.03);
});

test('there is ice everywhere the ground lies under the lake', () => {
  const holes = [];
  for (let x = lake.x - lake.reach; x < lake.x + lake.reach; x += 3) {
    for (let z = lake.z - lake.reach; z < lake.z + lake.reach; z += 3) {
      if (lake.inside(x, z) < -3) continue;
      if (!hasIce(x, z)) holes.push([x, z]);
    }
  }
  expect(holes).toEqual([]);
});
