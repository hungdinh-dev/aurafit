#!/usr/bin/env node
// Synthesises the app's short sound effects into assets/sounds/*.wav (mono, 16-bit, 22.05 kHz).
// The sounds are generated here from sine/triangle tones, so there is no third-party audio and no
// licence to track. Re-run after changing a recipe:   node scripts/build-sounds.mjs
import { Buffer } from 'node:buffer';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RATE = 22050;
const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'sounds');

/** Note name → frequency (A4 = 440 Hz). */
function hz(note) {
  const m = /^([A-G])(#?)(\d)$/.exec(note);
  const semis = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 }[m[1]] + (m[2] ? 1 : 0) + (Number(m[3]) - 4) * 12;
  return 440 * 2 ** (semis / 12);
}

/**
 * One tone: start (s), length (s), frequency (Hz or note; `to` glides), wave, gain,
 * attack and exponential decay (s).
 */
function render(length, tones) {
  const buf = new Float32Array(Math.ceil(length * RATE));
  for (const t of tones) {
    const f0 = typeof t.f === 'string' ? hz(t.f) : t.f;
    const f1 = t.to ? (typeof t.to === 'string' ? hz(t.to) : t.to) : f0;
    const start = Math.floor(t.at * RATE);
    const n = Math.floor(t.len * RATE);
    const attack = Math.max(1, Math.floor((t.attack ?? 0.005) * RATE));
    const decay = t.decay ?? t.len / 3;
    let phase = 0;
    for (let i = 0; i < n && start + i < buf.length; i++) {
      const p = i / n;
      const f = f0 + (f1 - f0) * p;
      phase += (2 * Math.PI * f) / RATE;
      const env = Math.min(1, i / attack) * Math.exp(-i / RATE / decay) * Math.min(1, (n - i) / (0.01 * RATE));
      let s = Math.sin(phase);
      if (t.wave === 'triangle') s = (2 / Math.PI) * Math.asin(Math.sin(phase));
      // A soft octave partial gives a bell / marimba colour.
      if (t.bell) s = 0.75 * s + 0.25 * Math.sin(phase * 2.01);
      buf[start + i] += s * env * (t.gain ?? 0.4);
    }
  }
  return buf;
}

function wav(samples) {
  const data = Buffer.alloc(samples.length * 2);
  let peak = 0;
  for (const s of samples) peak = Math.max(peak, Math.abs(s));
  const norm = peak > 0.7 ? 0.7 / peak : 1;
  samples.forEach((s, i) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s * norm)) * 32767), i * 2));
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write('WAVE', 8);
  h.write('fmt ', 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); // PCM
  h.writeUInt16LE(1, 22); // mono
  h.writeUInt32LE(RATE, 24);
  h.writeUInt32LE(RATE * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

const SOUNDS = {
  // A set / task checked off: two quick rising notes.
  tick: render(0.22, [
    { at: 0, len: 0.09, f: 'E6', wave: 'triangle', gain: 0.35, decay: 0.05 },
    { at: 0.06, len: 0.15, f: 'B6', wave: 'triangle', gain: 0.3, decay: 0.07 },
  ]),
  // Something saved / logged: a soft upward pop.
  pop: render(0.16, [{ at: 0, len: 0.15, f: 520, to: 880, gain: 0.45, decay: 0.05, attack: 0.003 }]),
  // Undo / un-check: a short falling blip.
  undo: render(0.16, [{ at: 0, len: 0.14, f: 'A5', to: 'E5', wave: 'triangle', gain: 0.3, decay: 0.06 }]),
  // Rest over: a three-note bell.
  chime: render(1.0, [
    { at: 0, len: 0.6, f: 'C6', bell: true, gain: 0.32, decay: 0.25 },
    { at: 0.14, len: 0.6, f: 'E6', bell: true, gain: 0.3, decay: 0.25 },
    { at: 0.28, len: 0.7, f: 'G6', bell: true, gain: 0.3, decay: 0.3 },
  ]),
  // Workout / focus session finished, celebrations: rising arpeggio into a chord.
  fanfare: render(1.4, [
    { at: 0, len: 0.16, f: 'C5', wave: 'triangle', gain: 0.3, decay: 0.12 },
    { at: 0.12, len: 0.16, f: 'E5', wave: 'triangle', gain: 0.3, decay: 0.12 },
    { at: 0.24, len: 0.16, f: 'G5', wave: 'triangle', gain: 0.3, decay: 0.12 },
    { at: 0.38, len: 1.0, f: 'C6', bell: true, gain: 0.3, decay: 0.4 },
    { at: 0.38, len: 1.0, f: 'E5', bell: true, gain: 0.18, decay: 0.4 },
    { at: 0.38, len: 1.0, f: 'G5', bell: true, gain: 0.18, decay: 0.4 },
  ]),
  // Something failed: two low notes, falling.
  error: render(0.32, [
    { at: 0, len: 0.13, f: 'E4', wave: 'triangle', gain: 0.35, decay: 0.08 },
    { at: 0.14, len: 0.17, f: 'C4', wave: 'triangle', gain: 0.35, decay: 0.1 },
  ]),
};

mkdirSync(out, { recursive: true });
for (const [name, samples] of Object.entries(SOUNDS)) {
  const file = join(out, `${name}.wav`);
  const bytes = wav(samples);
  writeFileSync(file, bytes);
  console.log(`${name}.wav  ${(bytes.length / 1024).toFixed(1)} KB`);
}
