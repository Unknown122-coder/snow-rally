// The sound of the car, made in code: two oscillators for the engine, filtered noise for the snow under the tyres.
const VOLUME = 0.5;

export function createSound() {
  const context = new AudioContext();
  const output = context.createGain();
  output.gain.value = VOLUME;
  output.connect(context.destination);

  const engine = context.createOscillator(), low = context.createOscillator();
  engine.type = 'sawtooth';
  low.type = 'square';
  const rasp = context.createWaveShaper();
  rasp.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 3));
  const muffler = context.createBiquadFilter();
  muffler.type = 'lowpass';
  muffler.Q.value = 2;
  const engineGain = context.createGain();
  engine.connect(rasp);
  low.connect(rasp);
  rasp.connect(muffler).connect(engineGain).connect(output);

  const hiss = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const samples = hiss.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const snow = context.createBufferSource();
  snow.buffer = hiss;
  snow.loop = true;
  const band = context.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 1400;
  band.Q.value = 0.5;
  const snowGain = context.createGain();
  snow.connect(band).connect(snowGain).connect(output);
  for (const source of [engine, low, snow]) source.start();

  let muted = false;
  return {
    toggleMute() {
      muted = !muted;
      output.gain.value = muted ? 0 : VOLUME;
    },
    update(car) {
      const soon = context.currentTime + 0.03;
      const pitch = (7400 * car.rpm) / 60;
      const snowLevel = car.air > 0.03 ? 0.01 : 0.12 * Math.min(1, car.v / 50) * (1 + 3 * Math.abs(car.sl));
      engine.frequency.linearRampToValueAtTime(pitch, soon);
      low.frequency.linearRampToValueAtTime(pitch / 2, soon);
      muffler.frequency.linearRampToValueAtTime(260 + 1500 * car.rpm * (0.4 + 0.6 * car.throttle), soon);
      engineGain.gain.linearRampToValueAtTime(0.1 + 0.1 * car.throttle, soon);
      snowGain.gain.linearRampToValueAtTime(snowLevel, soon);
    },
  };
}
