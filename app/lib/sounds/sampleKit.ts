/**
 * Builds a kit from recorded audio files in public/sounds/<id>/. Files are fetched and
 * decoded on first use and cached. Any cue without a file (or whose file fails to load)
 * plays the fallback kit's version instead, so a partial pack still works.
 */
import type { VerdictTone } from "~/components/dashboard/verdictTheme";
import type { Engine, Kit } from "./engine";
import { send } from "./engine";

export type SampleManifest = {
  id: string;
  name: string;
  description: string;
  /** File names relative to /sounds/<id>/. */
  files: {
    start?: string;
    reveal?: Partial<Record<VerdictTone, string>>;
    complete?: string;
    error?: string;
    click?: string;
  };
  /** Wet share sent to the reverb hall (0 to 1). Recordings usually carry their own room. */
  hall?: number;
  /** Per-kit gain, to match loudness with the synthesized kit. */
  gain?: number;
};

const buffers = new Map<string, Promise<AudioBuffer | null>>();

function load(e: Engine, url: string) {
  let p = buffers.get(url);
  if (!p) {
    p = fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((b) => e.ctx.decodeAudioData(b))
      .catch(() => null);
    buffers.set(url, p);
  }
  return p;
}

export function sampleKit(m: SampleManifest, fallback: Kit): Kit {
  const url = (file: string) => `/sounds/${m.id}/${file}`;
  const all = [m.files.start, m.files.complete, m.files.error, m.files.click, ...Object.values(m.files.reveal ?? {})].filter(
    (f): f is string => !!f,
  );

  /** Play `file`, or run `orElse` if there is none or it can't be decoded. */
  function play(e: Engine, t: number, file: string | undefined, orElse: () => void) {
    if (!file) return orElse();
    void load(e, url(file)).then((buf) => {
      if (!buf) return orElse();
      const src = e.ctx.createBufferSource();
      src.buffer = buf;
      const g = e.ctx.createGain();
      g.gain.value = m.gain ?? 1;
      src.connect(g);
      send(e, g, m.hall ?? 0.15);
      // Late if it had to load first; play now rather than skip.
      src.start(Math.max(t, e.ctx.currentTime));
    });
  }

  return {
    id: m.id,
    name: m.name,
    description: m.description,
    cues: {
      start: (e, t) => {
        // Warm the cache for the rest of the run.
        for (const f of all) void load(e, url(f));
        play(e, t, m.files.start, () => fallback.cues.start(e, t));
      },
      reveal: (e, t, tone) => play(e, t, m.files.reveal?.[tone], () => fallback.cues.reveal(e, t, tone)),
      complete: (e, t) => play(e, t, m.files.complete, () => fallback.cues.complete(e, t)),
      error: (e, t) => play(e, t, m.files.error, () => fallback.cues.error(e, t)),
      click: (e, t) => play(e, t, m.files.click, () => fallback.cues.click(e, t)),
    },
  };
}
