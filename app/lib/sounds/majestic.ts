/**
 * Kit 1, "Majestic": synthesized bells, a warm pad and a soft timpani in a reverb hall.
 * No audio files. The original single-file version is kept in backup/sound.majestic-v1.ts.bak.
 */
import type { Engine, Kit } from "./engine";
import { hz, send } from "./engine";

/** Struck bell: inharmonic partials, each fading faster than the one below. */
function bell(e: Engine, at: number, midi: number, level = 0.22, decay = 2.4) {
  const { ctx } = e;
  const bus = ctx.createGain();
  send(e, bus, 0.7);
  const f = hz(midi);
  for (const [ratio, amp] of [[1, 1], [2, 0.42], [3.01, 0.22], [4.2, 0.12], [5.43, 0.06]] as const) {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = f * ratio;
    const g = ctx.createGain();
    const d = decay / Math.sqrt(ratio);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(level * amp, at + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, at + d);
    osc.connect(g).connect(bus);
    osc.start(at);
    osc.stop(at + d + 0.05);
  }
}

/** Warm string pad: detuned saws behind a lowpass that opens as it swells. */
function pad(e: Engine, at: number, notes: number[], dur: number, level = 0.06, bright = 2200) {
  const { ctx } = e;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.Q.value = 0.7;
  filter.frequency.setValueAtTime(bright * 0.25, at);
  filter.frequency.exponentialRampToValueAtTime(bright, at + dur * 0.5);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(level, at + Math.min(0.5, dur * 0.35));
  g.gain.setValueAtTime(level, at + dur * 0.6);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  filter.connect(g);
  send(e, g, 0.9);
  for (const n of notes) {
    for (const cents of [-7, 7]) {
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.value = hz(n);
      osc.detune.value = cents;
      osc.connect(filter);
      osc.start(at);
      osc.stop(at + dur + 0.05);
    }
  }
}

/** Soft timpani: a low sine that drops into pitch, with a felt-mallet thump. */
function boom(e: Engine, at: number, midi: number, level = 0.5) {
  const { ctx } = e;
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(hz(midi) * 1.6, at);
  osc.frequency.exponentialRampToValueAtTime(hz(midi), at + 0.12);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(level, at + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 1.8);
  osc.connect(g);
  send(e, g, 0.35);
  osc.start(at);
  osc.stop(at + 1.9);
}

export const majestic: Kit = {
  id: "majestic",
  name: "Majestic",
  description: "Bells, strings and timpani in a hall. Built in, no downloads.",
  cues: {
    start: (e, t) => {
      pad(e, t, [36, 43, 48], 1.8, 0.045, 1400);
      bell(e, t + 0.05, 72, 0.12, 2.8);
    },
    reveal: (e, t, tone) => {
      if (tone === "ENTER") {
        // C major, rising arpeggio to the octave: triumphant.
        boom(e, t, 36, 0.55);
        pad(e, t, [48, 55, 64, 67], 3.2, 0.055, 3200);
        [60, 64, 67, 72, 76, 79].forEach((n, i) => bell(e, t + 0.08 + i * 0.085, n, 0.16, 2.8));
      } else if (tone === "WAIT") {
        // D suspended: poised, unresolved.
        boom(e, t, 38, 0.4);
        pad(e, t, [50, 55, 57, 62], 3, 0.05, 2000);
        [62, 67, 69, 74].forEach((n, i) => bell(e, t + 0.1 + i * 0.13, n, 0.13, 2.6));
      } else {
        // A minor, falling: grave but calm, not an alarm.
        boom(e, t, 33, 0.6);
        pad(e, t, [45, 52, 57, 60], 3.4, 0.055, 1200);
        [69, 64, 60, 57].forEach((n, i) => bell(e, t + 0.15 + i * 0.18, n, 0.12, 3));
      }
    },
    complete: (e, t) => {
      pad(e, t, [55, 62, 67, 71], 2.2, 0.045, 2600);
      [67, 71, 74, 79].forEach((n, i) => bell(e, t + i * 0.07, n, 0.13, 2.2));
    },
    error: (e, t) => {
      bell(e, t, 57, 0.11, 1.4);
      bell(e, t + 0.16, 52, 0.11, 1.8);
    },
    click: (e, t) => click(e, t),
  },
};

/**
 * Soft glassy tap: a short high sine with a fast pitch drop and a 2 ms noise transient,
 * mostly dry so it stays crisp. Pitch varies slightly so repeated clicks don't sound robotic.
 */
function click(e: Engine, at: number) {
  const { ctx } = e;
  const out = ctx.createGain();
  out.gain.value = 1;
  send(e, out, 0.08);

  const f = 1900 * (0.96 + Math.random() * 0.08);
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(f * 1.25, at);
  osc.frequency.exponentialRampToValueAtTime(f, at + 0.012);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(0.07, at + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.06);
  osc.connect(g).connect(out);
  osc.start(at);
  osc.stop(at + 0.07);

  const len = Math.floor(ctx.sampleRate * 0.004);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
  const noise = ctx.createBufferSource();
  noise.buffer = buf;
  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 3000;
  const ng = ctx.createGain();
  ng.gain.value = 0.05;
  noise.connect(hp).connect(ng).connect(out);
  noise.start(at);
}
