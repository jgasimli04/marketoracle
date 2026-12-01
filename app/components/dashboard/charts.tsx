/**
 * Report charts: price histogram, seller share bar, trend sparklines, score radar.
 * Colours come from app/app.css tokens; text always wears text tokens, never series colour.
 * Seller tones were checked with the dataviz palette validator (light #fff, dark #0a1622).
 */
import { useId, useState } from "react";
import type { PointerEvent } from "react";
import type { ComprehensiveAnalysis, TrendPoint } from "~/services/analyze.server";
import { Delta } from "~/components/brand";
import type { Direction } from "~/components/brand";
import { isBigPlayer } from "~/lib/marketplaces";
import { cn } from "~/lib/utils";

type Niche = ComprehensiveAnalysis["nicheAnalysis"];

const fmt = (n: number) => n.toLocaleString("en-US");
const money = (c: string, n: number) =>
  `${c}${n.toLocaleString("en-US", { maximumFractionDigits: n >= 100 ? 0 : 2 })}`;

/** Top-rounded bar anchored to the baseline (4px data-end radius). */
function barPath(x: number, y: number, w: number, h: number, r = 4) {
  if (h <= 0) return "";
  const rr = Math.min(r, w / 2, h);
  return `M${x} ${y + h}V${y + rr}Q${x} ${y} ${x + rr} ${y}H${x + w - rr}Q${x + w} ${y} ${x + w} ${y + rr}V${y + h}Z`;
}

// ================================================
// PRICE HISTOGRAM
// ================================================

interface Marker {
  key: string;
  /** Legend text. */
  label: string;
  /** Short text above the rule. */
  tag: string;
  value: number;
  stroke: string;
  dash?: string;
}

/**
 * Listings per price tier, with the suggested entry price and the median marked.
 * `yourPrice` adds the merchant's own price once we know it.
 */
export function PriceHistogram({ pricing, yourPrice }: { pricing: Niche["pricing"]; yourPrice?: number | null }) {
  const [hover, setHover] = useState<number | null>(null);
  const c = pricing.currency;
  const d = pricing.distribution;
  // Tier edges match nicheAnalysis; the open top tier runs to the dearest listing.
  const edges = [0, 25, 50, 100, Math.max(pricing.max, 150)];
  const bins = [
    { label: `Under ${c}25`, n: d.under25 },
    { label: `${c}25-50`, n: d.tier25to50 },
    { label: `${c}50-100`, n: d.tier50to100 },
    { label: `${c}100+`, n: d.over100 },
  ];
  const total = bins.reduce((s, b) => s + b.n, 0);
  if (total === 0) return <p className="text-sm text-muted-foreground">No listing prices to chart.</p>;

  const markers: Marker[] = [
    { key: "entry", label: `Suggested entry ${money(c, pricing.suggestedEntry)}`, tag: `Entry ${money(c, pricing.suggestedEntry)}`, value: pricing.suggestedEntry, stroke: "var(--foreground)" },
    { key: "median", label: `Median ${money(c, pricing.median)}`, tag: `Median ${money(c, pricing.median)}`, value: pricing.median, stroke: "var(--muted-foreground)", dash: "4 4" },
  ];
  if (yourPrice != null && yourPrice > 0) {
    markers.push({ key: "yours", label: `Your price ${money(c, yourPrice)}`, tag: `You ${money(c, yourPrice)}`, value: yourPrice, stroke: "var(--electric)" });
  }

  const W = 600;
  const rowH = 18;
  const padX = 4;
  const bw = (W - padX * 2) / bins.length;
  const max = Math.max(...bins.map((b) => b.n), 1);

  // Position inside the tier the price falls in, so markers sit where the price is.
  const xOf = (price: number) => {
    let i = edges.findIndex((e, k) => k > 0 && price < e) - 1;
    if (i < 0) i = bins.length - 1;
    const lo = edges[i];
    const hi = edges[i + 1];
    const frac = Math.min(1, Math.max(0, (price - lo) / (hi - lo)));
    return padX + (i + frac) * bw;
  };

  // Tags sit above the plot. Each takes the row nearest the plot where it doesn't
  // overlap a tag already placed, so close prices stack instead of colliding.
  const tagW = (t: string) => t.length * 7 + 8;
  const placed: { row: number; from: number; to: number }[] = [];
  const tags = markers
    .map((m) => ({ m, x: xOf(m.value) }))
    .sort((a, b) => a.x - b.x)
    .map(({ m, x }) => {
      const w = tagW(m.tag);
      const from = Math.min(Math.max(x - w / 2, 0), W - w);
      let row = 0;
      while (placed.some((p) => p.row === row && from < p.to && from + w > p.from)) row++;
      placed.push({ row, from, to: from + w });
      return { m, x, row, cx: from + w / 2 };
    });
  const rows = Math.max(...tags.map((t) => t.row)) + 1;
  const plotTop = 8 + rows * rowH + 6;
  const baseY = plotTop + 150;
  const H = baseY + 30;
  const yOf = (n: number) => baseY - (n / max) * (baseY - plotTop - 22);

  const pct = (n: number) => Math.round((n / total) * 100);
  const describe = [
    ...bins.map((b) => `${b.label}: ${b.n} listings`),
    ...markers.map((m) => m.label),
  ].join("; ");

  return (
    <div className="grid gap-3">
      <svg
        className="block h-auto w-full overflow-visible"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Listings by price tier. ${describe}`}
        onPointerLeave={() => setHover(null)}
      >
        <line x1={0} x2={W} y1={baseY} y2={baseY} stroke="var(--border)" strokeWidth={1} />

        {/* Pass 1: bars */}
        {bins.map((b, i) => {
          const x = padX + i * bw + 1; // 1px each side = 2px surface gap between bars
          const w = bw - 2;
          const y = yOf(b.n);
          return (
            <path
              key={b.label}
              d={barPath(x, y, w, baseY - y)}
              fill="var(--chart-bar)"
              opacity={hover === null || hover === i ? 1 : 0.55}
              className="transition-opacity duration-150"
            />
          );
        })}

        {/* Pass 2: price markers, over the bars */}
        {tags.map(({ m, x, row, cx }) => {
          const tagY = plotTop - 8 - row * rowH;
          return (
            <g key={m.key} pointerEvents="none">
              {/* Surface ring keeps the rule legible where it crosses a bar */}
              <line x1={x} x2={x} y1={plotTop} y2={baseY} stroke="var(--card)" strokeWidth={5} />
              <line
                x1={x}
                x2={x}
                y1={plotTop}
                y2={baseY}
                stroke={m.stroke}
                strokeWidth={2}
                strokeDasharray={m.dash}
                strokeLinecap="round"
              />
              <text x={cx} y={tagY} textAnchor="middle" fontSize={12} fontWeight={600} fill="var(--foreground)" className="tabular-nums">
                {m.tag}
              </text>
            </g>
          );
        })}

        {/* Pass 3: labels and hit targets, over everything */}
        {bins.map((b, i) => {
          const cxBar = padX + (i + 0.5) * bw;
          const y = yOf(b.n);
          return (
            <g key={b.label}>
              <text
                x={cxBar}
                y={y - 8}
                textAnchor="middle"
                fontSize={13}
                fontWeight={600}
                fill="var(--foreground)"
                // Halo keeps the count readable where a marker rule passes behind it
                stroke="var(--card)"
                strokeWidth={5}
                strokeLinejoin="round"
                paintOrder="stroke"
                className="tabular-nums"
              >
                {hover === i ? `${b.n} · ${pct(b.n)}%` : b.n}
              </text>
              <text x={cxBar} y={H - 8} textAnchor="middle" fontSize={12} fontWeight={500} fill="var(--muted-foreground)">
                {b.label}
              </text>
              {/* Hit target: the whole column, taller than the bar */}
              <rect
                x={padX + i * bw}
                y={plotTop}
                width={bw}
                height={baseY - plotTop}
                fill="transparent"
                onPointerEnter={() => setHover(i)}
              >
                <title>{`${b.label}: ${b.n} listings (${pct(b.n)}%)`}</title>
              </rect>
            </g>
          );
        })}
      </svg>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-medium text-muted-foreground">
        <li className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px] bg-(--chart-bar)" aria-hidden />
          Listings
        </li>
        {markers.map((m) => (
          <li key={m.key} className="flex items-center gap-1.5">
            <svg width={14} height={10} aria-hidden>
              <line x1={7} x2={7} y1={0} y2={10} stroke={m.stroke} strokeWidth={2} strokeDasharray={m.dash ? "3 2" : undefined} />
            </svg>
            {m.label}
          </li>
        ))}
      </ul>
    </div>
  );
}

// ================================================
// SELLER SHARE BAR
// ================================================

interface Segment {
  name: string;
  count: number;
  big: boolean;
}

/** Stacked share of listings: big marketplaces on the left in one tone, independents in another. */
export function SellerShareBar({ competition }: { competition: Niche["competition"] }) {
  const [hover, setHover] = useState<Segment | null>(null);
  const total = competition.totalSellers;
  if (total === 0) return null;

  const top = competition.topSellers.map((s) => ({ name: s.name, count: s.count, big: isBigPlayer(s.name) }));
  const topBig = top.filter((s) => s.big).reduce((n, s) => n + s.count, 0);
  const topCount = top.reduce((n, s) => n + s.count, 0);
  const allBig = Math.round((competition.marketplaceDominance / 100) * total);
  const otherBig = Math.max(0, allBig - topBig);
  const otherIndie = Math.max(0, total - topCount - otherBig);

  const segments: Segment[] = [
    ...top.filter((s) => s.big),
    ...(otherBig > 0 ? [{ name: "Other marketplaces", count: otherBig, big: true }] : []),
    ...top.filter((s) => !s.big),
    ...(otherIndie > 0 ? [{ name: "Other independents", count: otherIndie, big: false }] : []),
  ];
  const bigCount = segments.filter((s) => s.big).reduce((n, s) => n + s.count, 0);
  const pct = (n: number) => Math.round((n / total) * 100);
  const groups = [
    { big: true, label: "Big marketplaces", count: bigCount },
    { big: false, label: "Independent stores", count: total - bigCount },
  ];

  return (
    <div className="grid gap-2">
      <div
        className="flex h-7 gap-[2px]"
        role="img"
        aria-label={`Share of listings: ${segments.map((s) => `${s.name} ${pct(s.count)}%`).join(", ")}`}
        onPointerLeave={() => setHover(null)}
      >
        {segments.map((s, i) => (
          <span
            key={s.name}
            title={`${s.name}: ${fmt(s.count)} listings (${pct(s.count)}%)`}
            onPointerEnter={() => setHover(s)}
            className={cn(
              "min-w-[3px] transition-opacity duration-150",
              s.big ? "bg-(--seg-marketplace)" : "bg-(--seg-independent)",
              i === 0 && "rounded-l-sm",
              i === segments.length - 1 && "rounded-r-sm",
              hover && hover !== s && "opacity-50",
            )}
            style={{ flexGrow: s.count, flexBasis: 0 }}
          />
        ))}
      </div>
      <p className="min-h-5 text-sm tabular-nums" aria-live="polite">
        {hover ? (
          <>
            <strong className="font-semibold">{hover.name}</strong>{" "}
            <span className="text-muted-foreground">
              · {hover.big ? "marketplace" : "independent"} · {fmt(hover.count)} listings ({pct(hover.count)}%)
            </span>
          </>
        ) : (
          <span className="flex flex-wrap gap-x-4 gap-y-1">
            {groups.map((g) => (
              <span key={g.label} className="inline-flex items-center gap-1.5">
                <span
                  className={cn("size-2.5 rounded-[3px]", g.big ? "bg-(--seg-marketplace)" : "bg-(--seg-independent)")}
                  aria-hidden
                />
                <span className="font-medium">{g.label}</span>
                <span className="text-muted-foreground">{pct(g.count)}%</span>
              </span>
            ))}
          </span>
        )}
      </p>
    </div>
  );
}

// ================================================
// SPARKLINES
// ================================================

function Sparkline({
  label,
  points,
  format,
  delta,
}: {
  label: string;
  points: { date: string; value: number }[];
  format: (v: number) => string;
  /** Change from first to last, already formatted, with its direction. */
  delta: { text: string; dir: Direction };
}) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 160;
  const H = 40;
  const pad = 4;
  const vals = points.map((p) => p.value);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const span = hi - lo || 1;
  const x = (i: number) => pad + (i * (W - pad * 2)) / (points.length - 1);
  const y = (v: number) => (hi === lo ? H / 2 : pad + (1 - (v - lo) / span) * (H - pad * 2));
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`).join(" ");
  const shown = hover ?? points.length - 1;
  const last = points.length - 1;

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const fx = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round(((fx - pad) / (W - pad * 2)) * last);
    setHover(Math.max(0, Math.min(last, i)));
  };

  return (
    <div className="grid min-w-0 gap-1">
      <div className="flex items-baseline justify-between gap-3 text-xs">
        <span className="font-medium text-muted-foreground">{label}</span>
        <span className="text-muted-foreground tabular-nums">
          {hover === null ? `${points.length} days` : new Date(`${points[shown].date}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}
        </span>
      </div>
      <div className="flex items-center gap-3">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-10 w-full max-w-40 overflow-visible"
          role="img"
          aria-label={`${label}, last ${points.length} days: ${points.map((p) => format(p.value)).join(", ")}`}
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
        >
          <path d={line} fill="none" stroke="var(--sky)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {hover !== null && (
            <line x1={x(hover)} x2={x(hover)} y1={0} y2={H} stroke="var(--drop-line)" strokeWidth={1} />
          )}
          <circle cx={x(shown)} cy={y(points[shown].value)} r={4} fill="var(--sky)" stroke="var(--card-surface, #000b14)" strokeWidth={2} />
        </svg>
        <div className="grid flex-none text-right">
          <span className="text-sm font-semibold tabular-nums">{format(points[shown].value)}</span>
          {hover === null && <Delta dir={delta.dir} size={12} className="text-xs font-medium">{delta.text}</Delta>}
        </div>
      </div>
    </div>
  );
}

const dirOf = (change: number, eps: number): Direction => (change > eps ? "up" : change < -eps ? "down" : "flat");
const signed = (n: number, digits = 0) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(digits)}`;

/** Price and sentiment over past runs. Renders nothing until a measure has two days of data. */
export function TrendSparklines({ history, currency }: { history?: TrendPoint[]; currency: string }) {
  if (!history) return null;
  const price = history.flatMap((p) => (p.price != null ? [{ date: p.date, value: p.price }] : []));
  const tone = history.flatMap((p) => (p.sentiment != null ? [{ date: p.date, value: p.sentiment }] : []));
  if (price.length < 2 && tone.length < 2) return null;

  return (
    <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
      {price.length >= 2 &&
        (() => {
          const first = price[0].value;
          const change = first ? ((price[price.length - 1].value - first) / first) * 100 : 0;
          return (
            <Sparkline
              label="Average price"
              points={price}
              format={(v) => money(currency, v)}
              delta={{ text: `${signed(change, 1)}%`, dir: dirOf(change, 0.5) }}
            />
          );
        })()}
      {tone.length >= 2 &&
        (() => {
          const change = (tone[tone.length - 1].value - tone[0].value) * 100;
          return (
            <Sparkline
              label="News sentiment"
              points={tone}
              format={(v) => `${signed(v * 100)}%`}
              delta={{ text: `${signed(change)} pts`, dir: dirOf(change, 2) }}
            />
          );
        })()}
    </div>
  );
}

// ================================================
// SCORE RADAR
// ================================================

/** Competition shown as ease (higher = easier). Reports saved before `explain` existed already stored ease. */
export const competitionEase = (niche: Niche) =>
  niche.explain || niche.factors ? 100 - niche.scores.competition : niche.scores.competition;

/**
 * The four component scores on orbit rings, with the overall score at the centre.
 * Drawn for the dark hero surface, but only uses theme tokens.
 */
export function ScoreRadar({ niche, size = 220 }: { niche: Niche; size?: number }) {
  const id = useId().replace(/:/g, "");
  const [hover, setHover] = useState<number | null>(null);
  const axes = [
    { label: "Opportunity", value: niche.scores.opportunity },
    { label: "Demand", value: niche.scores.demand },
    { label: "Competition", value: competitionEase(niche), note: "ease" },
    { label: "Price health", value: niche.scores.priceHealth },
  ].map((a) => ({ ...a, value: Math.max(0, Math.min(100, Math.round(a.value))) }));
  const overall = Math.max(0, Math.min(100, Math.round(niche.scores.overall)));

  const S = 300;
  const SIDE = 70;
  const cx = S / 2;
  const cy = S / 2;
  const R = 92;
  // Top, right, bottom, left
  const angle = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / axes.length;
  const pt = (i: number, v: number) => [cx + Math.cos(angle(i)) * (R * v) / 100, cy + Math.sin(angle(i)) * (R * v) / 100] as const;
  const poly = axes.map((a, i) => pt(i, Math.max(a.value, 4)).map((n) => n.toFixed(1)).join(",")).join(" ");

  const labelPos = (i: number) => {
    const [x, y] = pt(i, 100);
    const dx = Math.cos(angle(i));
    const dy = Math.sin(angle(i));
    return {
      x: x + dx * 14,
      y: y + dy * 12 + (dy < -0.5 ? -16 : dy > 0.5 ? 18 : 0),
      anchor: dx > 0.5 ? "start" : dx < -0.5 ? "end" : "middle",
    } as const;
  };

  return (
    <svg
      // Ring disc is `size` tall; the extra width holds the side labels.
      width={(size * (S + 2 * SIDE)) / S}
      height={size}
      viewBox={`${-SIDE} 0 ${S + 2 * SIDE} ${S}`}
      className="h-auto max-w-full overflow-visible"
      role="img"
      aria-label={`Overall score ${overall} of 100. ${axes.map((a) => `${a.label}${a.note ? ` (${a.note})` : ""} ${a.value}`).join(", ")}`}
      onPointerLeave={() => setHover(null)}
    >
      <defs>
        <linearGradient id={`rg${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="var(--chart-2)" stopOpacity={0.55} />
          <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0.35} />
        </linearGradient>
      </defs>

      {/* Orbit rings at 25 / 50 / 75 / 100 */}
      {[25, 50, 75, 100].map((v) => (
        <circle key={v} cx={cx} cy={cy} r={(R * v) / 100} fill="none" stroke="var(--track)" strokeWidth={v === 100 ? 2 : 1} />
      ))}
      {axes.map((_, i) => {
        const [x, y] = pt(i, 100);
        return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="var(--track)" strokeWidth={1} />;
      })}

      <polygon points={poly} fill={`url(#rg${id})`} stroke="var(--chart-2)" strokeWidth={2} strokeLinejoin="round" />

      {axes.map((a, i) => {
        const [x, y] = pt(i, Math.max(a.value, 4));
        const l = labelPos(i);
        const active = hover === i;
        return (
          <g key={a.label} onPointerEnter={() => setHover(i)}>
            <circle cx={x} cy={y} r={active ? 7 : 5} fill="var(--chart-2)" stroke="var(--card-surface, #000b14)" strokeWidth={2} />
            <text x={l.x} y={l.y - 9} textAnchor={l.anchor} fontSize={16} fontWeight={600} fill="var(--muted-foreground)">
              {a.label}
            </text>
            <text x={l.x} y={l.y + 13} textAnchor={l.anchor} fontSize={22} fontWeight={700} fill="var(--foreground)" className="tabular-nums">
              {a.value}
              {a.note && (
                <tspan fontSize={14} fontWeight={500} fill="var(--muted-foreground)">
                  {" "}
                  {a.note}
                </tspan>
              )}
            </text>
            {/* Hit target bigger than the dot */}
            <circle cx={x} cy={y} r={16} fill="transparent">
              <title>{`${a.label}${a.note ? ` (${a.note}, higher = easier)` : ""}: ${a.value} of 100`}</title>
            </circle>
          </g>
        );
      })}

      {/* Overall at the core, like the O of the mark */}
      <circle cx={cx} cy={cy} r={34} fill="var(--card-surface, #000b14)" stroke="var(--foreground)" strokeWidth={4} />
      <text x={cx} y={cy + 11} textAnchor="middle" fontSize={32} fontWeight={700} fill="var(--foreground)" className="tabular-nums">
        {overall}
      </text>
    </svg>
  );
}
