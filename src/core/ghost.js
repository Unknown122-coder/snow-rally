// A finished run, kept so it can be raced against: 30 places a second, and what the driver pressed.
// It stores where the car was instead of driving again, because browsers round numbers a little differently.
import { STEPS_PER_SECOND } from './physics.js';

const EVERY = 4; // steps between two samples
const FIELDS = ['x', 'y', 'z', 'h', 'p', 'q', 'st', 'dist', 'gy', 's', 'd'];
const TELEPORT = 5; // metres between two samples: it was put back on the road

export class Recorder {
  constructor() { this.samples = []; this.keys = []; }
  // once per step, step 0 is the moment the clock starts. keys = the pressed controls as bits
  add(step, car, keys) {
    if (step % EVERY === 0) for (const f of FIELDS) this.samples.push(car[f]);
    this.keys.push(keys);
  }
  pack() { return { samples: Float32Array.from(this.samples), keys: Uint8Array.from(this.keys) }; }
}

// Returns where the car was, `seconds` after the start; null once the run is over.
export function playBack({ samples }) {
  const size = FIELDS.length, last = samples.length / size - 1;
  const pose = { v: 0, sl: 0, air: 0 };
  return (seconds) => {
    const at = Math.max(0, (seconds * STEPS_PER_SECOND) / EVERY);
    if (at > last) return null;
    const i = Math.min(Math.floor(at), last - 1), a = i * size, b = a + size;
    const jumped = Math.hypot(samples[b] - samples[a], samples[b + 2] - samples[a + 2]) > TELEPORT;
    const mix = jumped ? 0 : at - i;
    FIELDS.forEach((f, k) => { pose[f] = samples[a + k] + (samples[b + k] - samples[a + k]) * mix; });
    return pose;
  };
}
