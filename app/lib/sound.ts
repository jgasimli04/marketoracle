/**
 * Sound cues: a soft click on every interactive element, plus the moments that matter
 * (an analysis starting, the verdict, a store scan finishing, a failure).
 *
 * Cues come from the selected kit (app/lib/sounds). The AudioContext is created lazily inside
 * a user gesture (the Analyze click), which browsers need before they allow audio.
 * On/off and the chosen kit are saved per device (localStorage).
 */
import { useEffect, useState } from "react";
import type { VerdictTone } from "~/components/dashboard/verdictTheme";
import type { Kit } from "./sounds/engine";
import { getEngine } from "./sounds/engine";
import { majestic } from "./sounds/majestic";

/** Kit 1 is the default. Add recorded packs with sampleKit() (see sounds/sampleKit.ts). */
export const KITS: Kit[] = [majestic];

const ENABLED_KEY = "mo-sound";
const KIT_KEY = "mo-sound-kit";
const CHANGE_EVENT = "mo-sound-change";

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private mode: the choice still applies for this page view */
  }
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
}

export function isSoundEnabled(): boolean {
  return typeof window !== "undefined" && read(ENABLED_KEY) !== "off";
}

export function setSoundEnabled(on: boolean) {
  write(ENABLED_KEY, on ? "on" : "off");
}

export function currentKit(): Kit {
  const id = typeof window === "undefined" ? null : read(KIT_KEY);
  return KITS.find((k) => k.id === id) ?? KITS[0];
}

export function setKit(id: string) {
  write(KIT_KEY, id);
}

/** Stored preferences; defaults during SSR, then the saved values after hydration. */
export function useSoundPrefs() {
  const [prefs, setPrefs] = useState({ enabled: false, kit: KITS[0].id });
  useEffect(() => {
    const sync = () => setPrefs({ enabled: isSoundEnabled(), kit: currentKit().id });
    sync();
    window.addEventListener(CHANGE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return { ...prefs, setEnabled: setSoundEnabled, setKit };
}

function play(run: (kit: Kit, e: NonNullable<ReturnType<typeof getEngine>>, t: number) => void) {
  if (!isSoundEnabled()) return;
  const e = getEngine();
  if (!e) return;
  run(currentKit(), e, e.ctx.currentTime + 0.03);
}

export const sound = {
  /** Analysis started. */
  start() {
    play((k, e, t) => k.cues.start(e, t));
  },
  /** The verdict lands; each verdict has its own sound. */
  reveal(tone: VerdictTone) {
    play((k, e, t) => k.cues.reveal(e, t, tone));
  },
  /** A batch finished (store scan). */
  complete() {
    play((k, e, t) => k.cues.complete(e, t));
  },
  /** A button, link or control was pressed. */
  click() {
    play((k, e, t) => k.cues.click(e, t));
  },
  /** Something failed. */
  error() {
    play((k, e, t) => k.cues.error(e, t));
  },
};

// ================================================
// GLOBAL CLICK
// ================================================

const CLICKABLE =
  'button, a[href], summary, select, input[type="checkbox"], input[type="radio"], input[type="submit"], input[type="button"], ' +
  '[role="button"], [role="switch"], [role="checkbox"], [role="radio"], [role="tab"], [role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"], [role="option"]';

let lastClick = 0;

function clickFor(target: EventTarget | null) {
  const el = target instanceof Element ? target.closest(CLICKABLE) : null;
  if (!el || el.matches(':disabled, [aria-disabled="true"], [data-silent]') || el.closest("[data-silent]")) return;
  // One click per press, even when a press hits nested controls or fires twice.
  const now = performance.now();
  if (now - lastClick < 50) return;
  lastClick = now;
  sound.click();
}

/**
 * Plays the click for every interactive element on the page. Mount once (root.tsx).
 * Pointer presses sound on pointerdown so the click lands with the finger, not on release;
 * keyboard presses come through as click events with detail 0.
 * Add data-silent to an element (or an ancestor) to keep it quiet.
 */
export function useClickSound() {
  useEffect(() => {
    const onPointer = (e: PointerEvent) => {
      if (e.button === 0) clickFor(e.target);
    };
    const onClick = (e: MouseEvent) => {
      if (e.detail === 0) clickFor(e.target);
    };
    document.addEventListener("pointerdown", onPointer, true);
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("pointerdown", onPointer, true);
      document.removeEventListener("click", onClick, true);
    };
  }, []);
}
