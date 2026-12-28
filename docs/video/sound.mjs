// The sound of the announcement, made from sine waves and noise:  node docs/video/sound.mjs OUT.wav
// The times are those of index.html. A beat is 0.6 seconds, a bar 2.4.
import { writeFileSync } from "node:fs";
const RATE = 48000, LENGTH = 40.8, N = Math.round(RATE * LENGTH), TAU = Math.PI * 2;
const dry = [new Float32Array(N), new Float32Array(N)], wet = [new Float32Array(N), new Float32Array(N)];
const hz = (note) => 440 * 2 ** ((note - 69) / 12);
let seed = 7;
const noise = () => ((seed = (seed * 48271) % 2147483647) / 1073741823.5) - 1;
const play = (at, long, f, { gain = .1, pan = 0, room = .3 } = {}) => {
  const from = Math.round(at * RATE), l = Math.cos((pan + 1) * Math.PI / 4), r = Math.sin((pan + 1) * Math.PI / 4);
  for (let i = 0; i < long * RATE && from + i < N; i++) {
    const v = f(i / RATE) * gain * Math.min(1, i / 96, (long * RATE - i) / 480);
    dry[0][from + i] += v * l; dry[1][from + i] += v * r;
    wet[0][from + i] += v * l * room; wet[1][from + i] += v * r * room;
  }
};
const pluck = (at, note, gain, pan) => play(at, 1.4, (t) => Math.exp(-t * 5) * (Math.sin(TAU * hz(note) * t) + .35 * Math.exp(-t * 9) * Math.sin(TAU * 2 * hz(note) * t) + .15 * Math.exp(-t * 20) * Math.sin(TAU * 5 * hz(note) * t)), { gain, pan, room: .5 });
const thump = (at, gain, top = 95) => play(at, .45, (t) => Math.exp(-t * 11) * Math.sin(TAU * (42 * t + (top - 42) / 26 * (1 - Math.exp(-t * 26)))), { gain, room: .08 });
const heart = (at, gain) => { thump(at, gain); thump(at + .2, gain * .55, 75); };
const bell = (at, note, gain) => play(at, 2.6, (t) => Math.exp(-t * 2.6) * Math.sin(TAU * hz(note) * t + 1.4 * Math.exp(-t * 6) * Math.sin(TAU * hz(note) * 3 * t)), { gain, room: .7 });
const sweep = (at, long, gain) => { let low = 0, band = 0; play(at, long, (t) => { const x = t / long, f = .02 + .2 * Math.sin(Math.PI * x) ** 2; low += f * band; band += f * (noise() - low - .7 * band); return band * Math.sin(Math.PI * x) ** 2; }, { gain, room: .4 }); };
const tick = (at) => play(at, .03, (t) => noise() * Math.exp(-t * 260), { gain: .045, pan: .3 * noise(), room: .15 });

const CHORDS = [[38, 57, 60, 65, 69], [34, 57, 62, 65, 69], [41, 57, 60, 64, 67], [36, 55, 60, 64, 67]]; // Dm7 Bbmaj7 F C
for (let bar = 0; bar < 14; bar++) {
  const at = bar * 2.4, chord = CHORDS[bar % 4], full = bar >= 4;
  chord.forEach((note, i) => {
    const f = hz(note), soft = i ? .032 : .15;
    play(at, 3, (t) => { const env = Math.min(1, t / .5, (3 - t) / .7); let v = 0; for (let h = 1; h <= (i ? 5 : 2); h++) v += (Math.sin(TAU * f * h * 1.0015 * t) + Math.sin(TAU * f * h * .9985 * t)) / h ** 1.7; return env * v * .5; }, { gain: soft * (bar < 1 ? .6 : 1), pan: i ? (i - 2.5) * .35 : 0, room: i ? .5 : .05 });
  });
  heart(at, full ? .5 : .36);
  if (full) heart(at + 1.2, .4);
  if (bar >= 1) for (let k = 0; k < 8; k++) pluck(at + k * .3, chord[1 + [0, 2, 3, 1, 2, 3, 1, 2][k]] + 12, (full ? .07 : .045) * (k % 2 ? .7 : 1), k % 2 ? .45 : -.45);
}
// What happens on screen.
[4.8, 6, 7.2, 8.4].forEach((t, i) => bell(t, [69, 72, 76, 81][i], .06));
for (const t of [9.6, 19.2, 26.4, 33.6]) sweep(t - .25, 1.2, .5);
for (let t = 10.5; t < 13.6; t += .075) tick(t + .02 * noise());
thump(14.2, .5, 140); play(14.2, .35, (t) => Math.exp(-t * 9) * (Math.sin(TAU * 146.8 * t) + Math.sin(TAU * 155.6 * t)), { gain: .08 });
for (let t = 16.5; t < 17.2; t += .08) tick(t);
bell(17.6, 77, .07); bell(17.72, 84, .07);
for (let t = 20.5; t < 22.1; t += .07) tick(t + .015 * noise());
bell(22.4, 72, .06); bell(23.15, 79, .06); bell(24.4, 76, .06); bell(25.15, 81, .06);
sweep(26.7, 1.2, .2); sweep(30, 1, .2);
// The drop lands, and F major stays.
thump(34.6, .85, 120);
[29, 41, 53, 57, 60, 64, 67, 72].forEach((note, i) => play(34.6, 6.2, (t) => { const f = hz(note); return Math.min(1, t / .03) * Math.exp(-t * .55) * (Math.sin(TAU * f * 1.001 * t) + Math.sin(TAU * f * .999 * t) + .3 * Math.sin(TAU * 2 * f * t)); }, { gain: i < 2 ? .1 : .036, pan: (i - 3.5) * .2, room: .6 }));
[77, 81, 84].forEach((n, i) => bell(34.8 + i * .15, n, .05));
for (let t = 35.7; t < 37; t += .07) tick(t + .015 * noise());

// A small room: four combs on each side.
const mix = dry.map((side, s) => {
  const sum = Float32Array.from(side);
  for (const d of [1557, 1617, 1491, 1422].map((x) => Math.round(x * 1.6) + s * 37)) {
    const line = new Float32Array(d); let damp = 0;
    for (let i = 0, p = 0; i < N; i++, p = (p + 1) % d) { const v = line[p]; damp += .45 * (v - damp); line[p] = wet[s][i] + damp * .8; sum[i] += v * .22; }
  }
  return sum;
});
let peak = 0;
for (let i = 0; i < N; i++) for (const side of mix) { side[i] = Math.tanh(side[i] * 1.1) * Math.min(1, (N - i) / RATE / 1.2); peak = Math.max(peak, Math.abs(side[i])); }
const data = Buffer.alloc(44 + N * 4);
data.write("RIFF", 0); data.writeUInt32LE(36 + N * 4, 4); data.write("WAVEfmt ", 8); data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(2, 22);
data.writeUInt32LE(RATE, 24); data.writeUInt32LE(RATE * 4, 28); data.writeUInt16LE(4, 32); data.writeUInt16LE(16, 34); data.write("data", 36); data.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) mix.forEach((side, s) => data.writeInt16LE(Math.round(side[i] / peak * 29000), 44 + i * 4 + s * 2));
writeFileSync(process.argv[2], data);
