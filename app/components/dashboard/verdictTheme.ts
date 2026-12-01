/**
 * Whole-page verdict theme: sets <html data-verdict="enter|wait|avoid"> so every accent
 * token in app.css ("Verdict page theme") follows the report's verdict. On <html> so
 * portaled popovers and dialogs pick it up too. Pass null to return to brand blue.
 */
import { useEffect, useLayoutEffect } from "react";

export type VerdictTone = "ENTER" | "WAIT" | "AVOID";

// Layout effect so the theme lands before paint; plain effect on the server (no warning in React 18).
const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

export function useVerdictTheme(tone: VerdictTone | null | undefined) {
  useIsomorphicLayoutEffect(() => {
    if (!tone) return;
    const root = document.documentElement;
    root.dataset.verdict = tone.toLowerCase();
    // Runs on tone change and on leaving the page. Layout cleanups run before the next
    // page's layout effects, so navigating report → report hands the theme over cleanly.
    return () => {
      delete root.dataset.verdict;
    };
  }, [tone]);
}
