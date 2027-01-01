import { describe, expect, test } from 'vitest';
import { buildTrack, checkTrack } from '../../src/core/track.js';
import { createStage } from '../../src/core/stage.js';
import description from '../../stages/test.js';

const stage = createStage(description);
const { track } = stage;

describe('road line', () => {
  test('a corner turns by its angle and holds its radius', () => {
    const t = buildTrack([{ straight: 50 }, { turn: 90, radius: 30 }, { straight: 50 }]);
    expect(t.H[t.length]).toBeCloseTo(Math.PI / 2, 1);
    expect(Math.max(...t.K)).toBeCloseTo(1 / 30, 6);
    const right = buildTrack([{ straight: 200 }, { turn: 60, radius: 80 }]);
    expect(right.X.at(-1)).toBeGreaterThan(10); // right is +x when driving to -z
    expect(right.Z.at(-1)).toBeLessThan(-200);
  });
  test('a point placed at (s, d) is found again at the same (s, d)', () => {
    let worst = 0;
    for (let s = 5; s < track.length - 5; s += 3.7) {
      for (const d of [-9, -4.2, 0, 1.3, 7]) {
        const p = track.point(s, d);
        const at = track.locate(p.x, p.z, s + 6);
        worst = Math.max(worst, Math.abs(at.s - s), Math.abs(at.d - d));
      }
    }
    expect(worst).toBeLessThan(0.01);
  });
  test('locate without a guess finds the same place', () => {
    for (let s = 5; s < track.length - 5; s += 11) {
      const p = track.point(s, 3), at = stage.locate(p.x, p.z);
      expect(Math.abs(at.s - s)).toBeLessThan(0.05);
    }
  });
  test('the test stage keeps the limits, and really has a hairpin', () => {
    expect(checkTrack(track)).toEqual([]);
    expect(Math.max(...track.K)).toBeGreaterThan(1 / 14);
  });
  test('the check notices a road that is too tight or meets itself', () => {
    expect(checkTrack(buildTrack([{ straight: 20 }, { turn: 90, radius: 8 }, { straight: 20 }]))[0]).toMatch(/tighter/);
    expect(checkTrack(buildTrack([{ straight: 100 }, { turn: 340, radius: 40 }, { straight: 200 }]))[0]).toMatch(/only/);
  });
});

describe('ground', () => {
  const heightAt = (s, d) => { const p = track.point(s, d); return stage.ground(p.x, p.z, s, d); };
  test('the road has no steps', () => {
    for (let s = 1; s < track.length - 1; s += 0.5) expect(Math.abs(heightAt(s + 0.5, 0) - heightAt(s, 0))).toBeLessThan(0.14);
  });
  test('banks stand above the road', () => {
    let higher = 0, all = 0;
    for (let s = 20; s < 1500; s += 5) for (const d of [-5.4, 5.4]) { all++; if (heightAt(s, d) > heightAt(s, 0) + 0.1) higher++; }
    expect(higher / all).toBeGreaterThan(0.95);
  });
  test('no seam where the detailed strip meets the land', () => {
    let worst = 0;
    for (let s = 2; s < track.length - 2; s += 1.3) {
      for (const side of [1, -1]) {
        const w = stage.stripWidth(s, side) * side;
        worst = Math.max(worst, Math.abs(heightAt(s, w * 0.999) - heightAt(s, w * 1.001)));
      }
    }
    expect(worst).toBeLessThan(0.02);
  });
  test('the strip never reaches past the middle of a corner', () => {
    for (let s = 0; s <= track.length; s++) {
      const k = track.K[s];
      if (k) expect(stage.stripWidth(s, k) * Math.abs(k)).toBeLessThan(0.95);
    }
  });
  test('the land has no cliffs', () => {
    const { height } = stage.land, { cols, rows } = stage.grid;
    let steepest = 0;
    for (let r = 0; r < rows; r++) for (let c = 1; c < cols; c++) steepest = Math.max(steepest, Math.abs(height[r * cols + c] - height[r * cols + c - 1]) / 2);
    expect(steepest).toBeLessThan(0.75);
  });
  test('wheels stand on the ice, never under it', () => {
    const { lake } = stage, s = (lake.from + lake.to) / 2;
    for (let d = -30; d <= 30; d += 2) { const p = track.point(s, d); expect(stage.surface(p.x, p.z, s, d)).toBeGreaterThanOrEqual(lake.y); }
  });
});
