/**
 * Shared Web Audio engine for every sound kit: one lazy AudioContext, a limiter, a master
 * gain and a generated reverb hall. Kits either synthesize into it or play decoded samples.
 */
import type { VerdictTone } from "~/components/dashboard/verdictTheme";

export type Engine = { ctx: AudioContext; out: GainNode; hall: GainNode };

export type CueName = "start" | "reveal" | "complete" | "error";

/** A synthesized cue schedules nodes starting at `t` (AudioContext time). */
export type Kit = {
  id: string;
  name: string;
  description: string;
  cues: {
    start: (e: Engine, t: number) => void;
    reveal: (e: Engine, t: number, tone: VerdictTone) => void;
    complete: (e: Engine, t: number) => void;
    error: (e: Engine, t: number) => void;
    /** Pressing a button, link, switch or menu item. Keep it short and quiet. */
    click: (e: Engine, t: number) => void;
  };
};

const MASTER_VOLUME = 0.42;
let engine: Engine | null = null;

export function getEngine(): Engine | null {
  if (typeof window === "undefined") return null;
  if (engine) {
    if (engine.ctx.state === "suspended") void engine.ctx.resume().catch(() => {});
    return engine;
  }
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;

  const ctx = new Ctor();
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -14;
  limiter.ratio.value = 6;
  limiter.connect(ctx.destination);

  const out = ctx.createGain();
  out.gain.value = MASTER_VOLUME;
  out.connect(limiter);

  // Generated hall: three seconds of decaying stereo noise.
  const verb = ctx.createConvolver();
  const len = Math.floor(ctx.sampleRate * 3);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = ir.getChannelData(ch);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2;
  }
  verb.buffer = ir;
  const hall = ctx.createGain();
  hall.gain.value = 0.55;
  hall.connect(verb);
  verb.connect(out);

  engine = { ctx, out, hall };
  return engine;
}

export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** Route a voice to the dry bus and the hall. */
export function send(e: Engine, node: AudioNode, wet: number) {
  node.connect(e.out);
  const g = e.ctx.createGain();
  g.gain.value = wet;
  node.connect(g);
  g.connect(e.hall);
}
