import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { MESH_POSTER_KEY } from "~/lib/meshPoster";

/**
 * Animated WebGL mesh gradient behind the search hero
 * (tools.ui-layouts.com/mesh-gradients → @shadergradient/react): a sharp 3D plane.
 *
 * - Before the canvas draws (SSR, hydration, chunk download) the card shows a saved poster of the
 *   shader's first frame (root.tsx paints it pre-hydration), so refreshes don't flash.
 * - The canvas stays mounted; off screen or in a hidden tab only its render loop pauses.
 *   (The library's own `lazyLoad` unmounts it, recreating the WebGL context on scroll-back.)
 * - Colors ease to the verdict palette when a report lands.
 * - No WebGL or prefers-reduced-motion: the static poster / CSS base stays.
 */

export type MeshTone = "ENTER" | "WAIT" | "AVOID";
type Palette = readonly [string, string, string];

/** [highlight, secondary, deep]. Deep stays near-black so the legibility overlays work in every state. */
export const MESH_PALETTES: Record<"IDLE" | MeshTone, Palette> = {
  IDLE: ["#3351ff", "#7a5cff", "#020d1a"],
  ENTER: ["#1fc98a", "#0ea5a4", "#021a16"],
  WAIT: ["#ffb020", "#ff7a1a", "#1a1204"],
  AVOID: ["#ff4d6a", "#d6336c", "#1a0610"],
};

/**
 * Camera and plane placement, checked in a browser at the hero's real proportions (~3.5:1).
 * The original preset (cDistance 3.6, positionX 0.6) left the plane's edge and the empty, near-black
 * background visible on the right. Moving the plane left and the camera slightly closer keeps the
 * sharp diagonal folds while the plane covers the card through the whole animation (the ripple
 * moves the edges, so check several moments, not one frame). Closer than ~2.6 softens the folds.
 * Bump MESH_POSTER_KEY when changing these or the IDLE palette.
 */
const SCENE = {
  positionX: -0.6,
  positionY: 0,
  rotationZ: 50,
  cDistance: 3.1,
} as const;

const TONE_MS = 1600;

function canAnimate() {
  if (typeof window === "undefined") return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

// Start fetching the three.js chunk as soon as this module loads on the client
// (before hydration finishes) rather than after the component mounts.
let shaderModules: Promise<[typeof import("@shadergradient/react"), typeof import("@react-three/fiber")]> | undefined;
function loadShaderModules() {
  shaderModules ??= Promise.all([import("@shadergradient/react"), import("@react-three/fiber")]);
  return shaderModules;
}
if (typeof window !== "undefined" && canAnimate()) void loadShaderModules();

function hexToRgb(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as const;
}
function rgbToHex(r: number, g: number, b: number) {
  return "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
}
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * Eases the three shader colors toward `target`. The library has no color transition of its own
 * (its enableTransition only moves the camera). Retargeting mid-flight starts from the colors on
 * screen, so it never jumps. Colour props only swap uniforms; three.js reuses the compiled program.
 */
function useTweenedPalette(target: Palette) {
  const [colors, setColors] = useState<Palette>(target);
  const current = useRef<Palette>(target);
  useEffect(() => {
    const from = current.current.map(hexToRgb);
    const to = target.map(hexToRgb);
    if (from.every((c, i) => c.every((v, j) => v === to[i][j]))) return;
    const duration = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : TONE_MS;
    const start = performance.now();
    let id = 0;
    const step = (now: number) => {
      const t = duration === 0 ? 1 : Math.min(1, (now - start) / duration);
      const k = easeInOut(t);
      const next = from.map((c, i) =>
        rgbToHex(c[0] + (to[i][0] - c[0]) * k, c[1] + (to[i][1] - c[1]) * k, c[2] + (to[i][2] - c[2]) * k),
      ) as unknown as Palette;
      current.current = next;
      setColors(next);
      if (t < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [target]);
  return colors;
}

const ShaderLayer = lazy(async () => {
  const [{ ShaderGradientCanvas, ShaderGradient }, { useThree }] = await loadShaderModules();

  function RenderLoop({ paused }: { paused: boolean }) {
    const setFrameloop = useThree((s) => s.setFrameloop);
    useEffect(() => {
      setFrameloop(paused ? "never" : "always");
    }, [paused, setFrameloop]);
    return null;
  }

  /**
   * The animation starts at t=0 on every load, so its first frame is always the same.
   * Save it once (brand-blue state only); root.tsx paints it before hydration next time.
   */
  function PosterCapture({ onReady, capture }: { onReady: () => void; capture: boolean }) {
    const gl = useThree((s) => s.gl);
    useEffect(() => {
      let id = requestAnimationFrame(() => {
        id = requestAnimationFrame(() => {
          onReady();
          try {
            if (!capture || localStorage.getItem(MESH_POSTER_KEY)) return;
            const url = gl.domElement.toDataURL("image/jpeg", 0.82);
            if (url.length > 32 && url.length < 400_000) {
              for (const k of Object.keys(localStorage)) {
                if (k.startsWith("mo-mesh-poster-") && k !== MESH_POSTER_KEY) localStorage.removeItem(k);
              }
              localStorage.setItem(MESH_POSTER_KEY, url);
            }
          } catch {
            // Storage full or blocked: the CSS base still covers first paint.
          }
        });
      });
      return () => cancelAnimationFrame(id);
    }, [gl, onReady, capture]);
    return null;
  }

  function Layer({ onReady, paused, palette }: { onReady: () => void; paused: boolean; palette: Palette }) {
    const [c1, c2, c3] = useTweenedPalette(palette);
    return (
      <ShaderGradientCanvas
        style={{ position: "absolute", inset: 0 }}
        pixelDensity={1}
        fov={45}
        pointerEvents="none"
        lazyLoad={false}
        powerPreference="low-power"
        preserveDrawingBuffer
      >
        <RenderLoop paused={paused} />
        <PosterCapture onReady={onReady} capture={palette === MESH_PALETTES.IDLE} />
        <ShaderGradient
          animate="on"
          type="plane"
          shader="defaults"
          uTime={0}
          uSpeed={0.08}
          uStrength={1.6}
          uDensity={1.1}
          uFrequency={5.5}
          uAmplitude={1}
          positionX={SCENE.positionX}
          positionY={SCENE.positionY}
          positionZ={0}
          rotationX={0}
          rotationY={10}
          rotationZ={SCENE.rotationZ}
          color1={c1}
          color2={c2}
          color3={c3}
          reflection={0.1}
          cAzimuthAngle={180}
          cPolarAngle={90}
          cDistance={SCENE.cDistance}
          cameraZoom={1}
          lightType="3d"
          brightness={1.2}
          envPreset="city"
          grain="off"
          toggleAxis={false}
          zoomOut={false}
          hoverState=""
          enableTransition={false}
        />
      </ShaderGradientCanvas>
    );
  }
  return { default: Layer };
});

export function MeshGradient({ tone = null }: { tone?: MeshTone | null }) {
  const palette = MESH_PALETTES[tone ?? "IDLE"];
  const [enabled, setEnabled] = useState(false);
  const [ready, setReady] = useState(false);
  const markReady = useCallback(() => setReady(true), []);
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setEnabled(canAnimate());
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el) return;
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { rootMargin: "100px" });
    io.observe(el);
    const onVis = () => setTabVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVis);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [enabled]);

  return (
    <div ref={ref} aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      {/* Saved first frame (see PosterCapture); empty on a first-ever visit */}
      <div className="mesh-poster absolute inset-0" />
      {enabled && (
        <div className="absolute inset-0 transition-opacity duration-500 ease-out" style={{ opacity: ready ? 1 : 0 }}>
          <Suspense fallback={null}>
            <ShaderLayer onReady={markReady} paused={!inView || !tabVisible} palette={palette} />
          </Suspense>
        </div>
      )}
      {/* Overlays bleed 1px past the canvas: the WebGL canvas is a GPU layer snapped to whole
          pixels, and at a fractional card position an uncovered 1px column showed as a hard line. */}
      {/* Keeps headline and form legible: dark on the copy side, open on the right */}
      <div className="absolute -inset-px bg-[linear-gradient(100deg,rgba(0,11,20,0.82)_0%,rgba(0,11,20,0.45)_45%,rgba(0,11,20,0)_80%)]" />
      {/* Soft floor so chips sit on calm ground */}
      <div className="absolute -inset-x-px -bottom-px h-1/3 bg-[linear-gradient(0deg,rgba(0,11,20,0.55),rgba(0,11,20,0))]" />
      {/* Very fine film grain, CSS-only so it stays crisp at any DPR */}
      <div className="mesh-grain absolute inset-0 opacity-[0.16] mix-blend-soft-light" />
    </div>
  );
}
