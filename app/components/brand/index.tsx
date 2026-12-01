/**
 * Oraken brand components (Oraken identity), styled with Tailwind.
 * Spec: docs/brand/Oraken-Brand-Technical-Spec.md
 *
 * NOTE: <OrakenMark> is a vector approximation traced from the brand board.
 * Replace it with the designer's symbol.svg once delivered (spec §4.3, §14.1).
 */
import { useId } from "react";
import type { CSSProperties, ReactNode } from "react";
import { cn } from "~/lib/utils";

/* ------------------------------------------------------------------ */
/* Logo                                                                */
/* ------------------------------------------------------------------ */

interface MarkProps {
  size?: number;
  /** Colour of the "O". Defaults to currentColor (white on dark, ink on light). */
  color?: string;
  /** Rotate the orbit rings slowly (loader / splash). */
  animated?: boolean;
  title?: string;
}

export function OrakenMark({ size = 32, color = "currentColor", animated = false, title }: MarkProps) {
  const id = useId().replace(/:/g, "");
  // Below 24px, drop the outer ring (spec §4.3).
  const showOuter = size >= 24;
  const origin: CSSProperties = { transformOrigin: "585px 968px" };

  return (
    <svg
      width={size}
      height={(size * 280) / 380}
      viewBox="345 830 380 280"
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <defs>
        {/* Rings never show inside the O's counter */}
        <mask id={`m${id}`} maskUnits="userSpaceOnUse" x="300" y="780" width="480" height="380">
          <rect x="300" y="780" width="480" height="380" fill="#fff" />
          <circle cx="585" cy="968" r="131" fill="#000" />
        </mask>
      </defs>
      <g mask={`url(#m${id})`}>
        {showOuter && (
          <g className={animated ? "orbit-spin orbit-spin--rev" : undefined} style={origin}>
            <ellipse cx="470" cy="1050" rx="118" ry="23" transform="rotate(22 470 1050)" fill="none" stroke="#3386FF" strokeWidth="19" />
          </g>
        )}
        <g className={animated ? "orbit-spin" : undefined} style={origin}>
          <ellipse cx="505" cy="992" rx="112" ry="48" transform="rotate(32 505 992)" fill="none" stroke="#3351FF" strokeWidth="35" />
        </g>
      </g>
      <circle cx="585" cy="968" r="109" fill="none" stroke={color} strokeWidth="44" />
    </svg>
  );
}

export function Lockup({ size = 36 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-3 text-foreground">
      <OrakenMark size={size} />
      <span className="text-xl font-medium tracking-[-0.01em]">Oraken</span>
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Direction chevrons: colour is always paired with a chevron/sign    */
/* ------------------------------------------------------------------ */

export type Direction = "strong-up" | "up" | "flat" | "down";

export function Chevron({ dir, size = 14 }: { dir: Direction; size?: number }) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 16 16",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2.4,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  if (dir === "strong-up")
    return (
      <svg {...common}>
        <path d="M3 8.5L8 3.5L13 8.5" />
        <path d="M3 13L8 8L13 13" />
      </svg>
    );
  if (dir === "up")
    return (
      <svg {...common}>
        <path d="M3 10.5L8 5.5L13 10.5" />
      </svg>
    );
  if (dir === "down")
    return (
      <svg {...common}>
        <path d="M3 5.5L8 10.5L13 5.5" />
      </svg>
    );
  return (
    <svg {...common}>
      <path d="M3.5 8H12.5" />
    </svg>
  );
}

const DIR_LABEL: Record<Direction, string> = {
  "strong-up": "Strongly up",
  up: "Up",
  flat: "Flat",
  down: "Down",
};

export function Delta({
  dir,
  children,
  size,
  className,
}: {
  dir: Direction;
  children?: ReactNode;
  size?: number;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 tabular-nums",
        dir === "down" ? "text-down" : dir === "flat" ? "text-muted-foreground" : "text-up",
        className,
      )}
    >
      <Chevron dir={dir} size={size} />
      <span className="sr-only">{DIR_LABEL[dir]}</span>
      {children}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Orbit progress ring (scores, confidence)                            */
/* ------------------------------------------------------------------ */

export function ScoreRing({
  value,
  size = 72,
  stroke = 6,
  label,
}: {
  value: number;
  size?: number;
  stroke?: number;
  label?: string;
}) {
  const id = useId().replace(/:/g, "");
  const v = Math.max(0, Math.min(100, Math.round(value)));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <span className="relative inline-grid place-items-center" role="img" aria-label={`${label ?? "Score"}: ${v} of 100`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <defs>
          <linearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="var(--sky)" />
            <stop offset="100%" stopColor="var(--electric)" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--track)" strokeWidth={stroke} />
        <circle
          className="transition-[stroke-dashoffset] duration-600 ease-brand motion-reduce:transition-none"
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`url(#g${id})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v / 100)}
        />
      </svg>
      <span
        className="absolute inset-0 grid place-items-center font-bold tracking-[-0.01em] tabular-nums"
        style={{ fontSize: Math.round(size * 0.3) }}
      >
        {v}
      </span>
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Loader                                                              */
/* ------------------------------------------------------------------ */

export function OrbitLoader({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 px-6 py-16 text-center" role="status" aria-live="polite">
      <OrakenMark size={88} animated />
      <p className="text-sm text-muted-foreground">{label}</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* House-style chart (spec §6)                                         */
/* ------------------------------------------------------------------ */

export interface ChartPoint {
  label: string;
  value: number;
  /** Text shown above the point. Defaults to the value. */
  display?: string;
}

export function BrandChart({
  points,
  height = 220,
  ariaLabel,
}: {
  points: ChartPoint[];
  height?: number;
  ariaLabel: string;
}) {
  const id = useId().replace(/:/g, "");
  const W = 600;
  const H = height;
  const padX = 40;
  const padTop = 36;
  const padBottom = 52; // room for chevrons + labels
  const n = points.length;
  if (n === 0) return null;

  const max = Math.max(...points.map((p) => p.value), 1);
  const x = (i: number) => (n === 1 ? W / 2 : padX + (i * (W - padX * 2)) / (n - 1));
  const baseY = H - padBottom;
  const y = (v: number) => padTop + (1 - v / max) * (baseY - padTop);

  const coords = points.map((p, i) => [x(i), y(p.value)] as const);
  const line = coords.map(([cx, cy], i) => `${i ? "L" : "M"}${cx.toFixed(1)} ${cy.toFixed(1)}`).join(" ");
  const area = `${line} L${coords[n - 1][0].toFixed(1)} ${baseY} L${coords[0][0].toFixed(1)} ${baseY} Z`;
  const peak = points.reduce((best, p, i) => (p.value > points[best].value ? i : best), 0);
  const len = coords.reduce(
    (acc, [cx, cy], i) => (i ? acc + Math.hypot(cx - coords[i - 1][0], cy - coords[i - 1][1]) : 0),
    0,
  );

  return (
    <svg className="block h-auto w-full overflow-visible" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel}>
      <defs>
        <linearGradient id={`f${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--electric)" stopOpacity={0.25} />
          <stop offset="100%" stopColor="var(--electric)" stopOpacity={0} />
        </linearGradient>
      </defs>

      {/* Oracle orb backdrop */}
      <circle cx={W * 0.6} cy={(padTop + baseY) / 2} r={(baseY - padTop) * 0.62} fill="var(--orb)" opacity={0.7} />

      <path d={area} fill={`url(#f${id})`} />

      {coords.map(([cx, cy], i) => (
        <line
          key={`d${i}`}
          x1={cx}
          x2={cx}
          y1={cy + 6}
          y2={baseY}
          stroke="var(--drop-line)"
          strokeWidth={1}
          strokeDasharray="3 4"
        />
      ))}

      <path
        className="chart-line"
        d={line}
        fill="none"
        stroke="var(--electric)"
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
        style={{ "--len": Math.ceil(len) } as CSSProperties}
      />

      {coords.map(([cx, cy], i) => {
        const fill = i === peak ? "var(--sky)" : i === 0 ? "var(--foreground)" : "var(--electric)";
        const prev = i ? points[i - 1].value : null;
        const dir: Direction | null =
          prev === null ? null : points[i].value > prev ? "up" : points[i].value < prev ? "down" : "flat";
        return (
          <g key={`p${i}`} className="chart-pt" style={{ animationDelay: `${300 + i * 30}ms` }}>
            <circle cx={cx} cy={cy} r={5} fill={fill} />
            <text x={cx} y={cy - 14} textAnchor="middle" fontSize={13} fontWeight={600} fill="var(--foreground)" className="tabular-nums">
              {points[i].display ?? points[i].value}
            </text>
            {dir && (
              <g
                transform={`translate(${cx - 7} ${baseY + 6})`}
                color={dir === "up" ? "var(--up)" : dir === "down" ? "var(--down)" : "var(--muted-foreground)"}
              >
                <Chevron dir={dir} size={14} />
              </g>
            )}
            <text x={cx} y={H - 8} textAnchor="middle" fontSize={12} fontWeight={500} fill="var(--muted-foreground)">
              {points[i].label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
