// The road line: straights and corners, turned into one point per metre.
//   s = metres along the road, d = metres right of its middle, h = heading (0 looks to -z, growing to the right)
//   k = curvature: 1 / radius, positive in a right-hand corner
import { clamp } from './math.js';

const RADIANS = Math.PI / 180;

// A corner eases in and out, so the steering wheel never has to jump.
function curvatureOf(piece) {
  if (!piece.turn) return { length: piece.straight, at: () => 0 };
  const angle = Math.abs(piece.turn) * RADIANS;
  const k = 1 / piece.radius;
  const ease = Math.min(piece.ease ?? clamp(piece.radius * 0.6, 6, 30), (angle / k) * 0.8);
  const length = angle / k + ease;
  return { length, at: (u) => Math.sign(piece.turn) * k * clamp(Math.min(u, length - u) / ease) };
}

// pieces: { straight: metres } or { turn: degrees (right is positive), radius: metres, ease? }
// Returns the line, and where each piece begins and ends.
export function buildTrack(pieces, heading = 0) {
  const parts = [];
  let total = 0;
  for (const piece of pieces) {
    const part = { ...curvatureOf(piece), from: total };
    total += part.length;
    part.to = total;
    parts.push(part);
  }
  const count = Math.floor(total);
  const X = new Float64Array(count + 1), Z = new Float64Array(count + 1), H = new Float64Array(count + 1), K = new Float64Array(count + 1);
  H[0] = heading * RADIANS;
  for (let i = 0, p = 0; i <= count; i++) {
    while (p < parts.length - 1 && i + 0.5 >= parts[p].to) p++;
    K[i] = parts[p].at(clamp(i + 0.5 - parts[p].from, 0, parts[p].length));
    if (i === count) break;
    // each metre is an exact arc
    const half = K[i] / 2, chord = Math.abs(half) > 1e-6 ? Math.sin(half) / half : 1;
    X[i + 1] = X[i] + Math.sin(H[i] + half) * chord;
    Z[i + 1] = Z[i] - Math.cos(H[i] + half) * chord;
    H[i + 1] = H[i] + K[i];
  }

  const line = { x: 0, z: 0, h: 0, k: 0 };
  // The middle of the road at s. Reuses one object: read it before the next call.
  function middle(s) {
    const i = clamp(Math.floor(s), 0, count - 1), u = s - i;
    const half = (K[i] * u) / 2, chord = Math.abs(half) > 1e-6 ? (Math.sin(half) / half) * u : u;
    line.x = X[i] + Math.sin(H[i] + half) * chord;
    line.z = Z[i] - Math.cos(H[i] + half) * chord;
    line.h = H[i] + K[i] * u;
    line.k = K[i];
    return line;
  }

  return {
    length: count,
    pieces: parts.map(({ from, to }) => [from, to]),
    X, Z, H, K,
    middle,
    heading: (s) => middle(s).h,
    // world position of (s, d)
    point(s, d) {
      const m = middle(s);
      return { x: m.x + Math.cos(m.h) * d, z: m.z + Math.sin(m.h) * d };
    },
    // Road position of a world point. near = a guess of s: it finds the closest part of the road around there.
    // Past the ends of the road, d is the distance to the end.
    locate(x, z, near) {
      let i = clamp(Math.round(near), 0, count);
      const away = (j) => (X[j] - x) ** 2 + (Z[j] - z) ** 2;
      let best = away(i);
      for (const step of [1, -1]) {
        for (let j = i + step; j >= 0 && j <= count; j += step) {
          const a = away(j);
          if (a >= best) break;
          best = a;
          i = j;
        }
      }
      let s = i;
      for (let round = 0; round < 4; round++) {
        const m = middle(s), dx = x - m.x, dz = z - m.z;
        const along = dx * Math.sin(m.h) - dz * Math.cos(m.h);
        const right = dx * Math.cos(m.h) + dz * Math.sin(m.h);
        const move = along / Math.max(0.3, 1 - m.k * right);
        s = clamp(s + clamp(move, -2, 2), 0, count);
        if (Math.abs(move) < 1e-6) break;
      }
      const m = middle(s), dx = x - m.x, dz = z - m.z;
      const right = dx * Math.cos(m.h) + dz * Math.sin(m.h);
      const atEnd = s === 0 || s === count;
      return { s, d: atEnd ? Math.hypot(dx, dz) * (right < 0 ? -1 : 1) : right };
    },
  };
}

// Problems that would make the ground fold or two roads meet. An empty list means the track is fine.
export function checkTrack(track, { minRadius = 12, minGap = 40 } = {}) {
  const problems = [];
  const { X, Z, K, length } = track;
  for (let i = 0; i <= length; i++) {
    if (Math.abs(K[i]) > 1 / minRadius + 1e-9) { problems.push(`corner tighter than ${minRadius} m at ${i} m`); break; }
  }
  let worst = Infinity, where = null;
  for (let i = 0; i <= length; i += 4) {
    for (let j = i + 160; j <= length; j += 4) {
      const gap = Math.hypot(X[i] - X[j], Z[i] - Z[j]);
      if (gap < worst) { worst = gap; where = [i, j]; }
    }
  }
  if (worst < minGap) problems.push(`only ${worst.toFixed(0)} m between ${where[0]} m and ${where[1]} m`);
  return problems;
}
