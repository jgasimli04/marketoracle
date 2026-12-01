/**
 * PDF version of a saved report, in the Oraken style (spec: docs/brand).
 * Drawn with pdfkit; Albert Sans is embedded so any Latin keyword renders.
 */

import PDFDocument from "pdfkit";
import type { ComprehensiveAnalysis } from "./analyze.server";
import { countryLabel } from "~/lib/markets";
import {
  DISCLAIMER,
  SOURCE_INFO,
  dataConfidence,
  dataConfidenceSentence,
  missingSourceNotices,
  priceRange,
  reportSources,
  reviewHurdle,
  verdictSummary,
} from "~/lib/report";
import type { SourceKey } from "~/lib/report";
import { listingKit } from "~/lib/listing";
import regularFont from "~/assets/fonts/AlbertSans-Regular.ttf?inline";
import semiboldFont from "~/assets/fonts/AlbertSans-SemiBold.ttf?inline";
import boldFont from "~/assets/fonts/AlbertSans-Bold.ttf?inline";

type Analysis = ComprehensiveAnalysis;
type Doc = PDFKit.PDFDocument;

// ---- brand tokens (app/app.css, light theme) ----
const INK = "#000B14";
const ELECTRIC = "#3351FF";
const SKY = "#3386FF";
const ICE = "#DCE8FF";
const MIST = "#F4F8FF";
const MUTED = "#666D72";
const LINE = "#E3E6EA";
const TRACK = "#E9EEF6";

const PAGE = { w: 595.28, h: 841.89 }; // A4
const M = 48; // margin
const W = PAGE.w - M * 2;
const BOTTOM = PAGE.h - 56; // keep clear of the footer

const fontBuffer = (dataUrl: string) => Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");

/** Characters the embedded font can't draw. */
const clean = (s: string) =>
  s
    .replace(/→/g, "->")
    .replace(/←/g, "<-")
    .replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}]/gu, "")
    .replace(/️/g, "");

const fmt = (n: number) => n.toLocaleString("en-US");
const titleCase = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

export async function renderReportPdf(a: Analysis, opts: { savedAt?: string } = {}): Promise<Buffer> {
  const doc = new PDFDocument({
    size: "A4",
    margins: { top: M, bottom: 0, left: M, right: M },
    bufferPages: true,
    info: {
      Title: `Oraken report: ${a.meta.keyword}`,
      Author: "Oraken",
      Subject: `Market report for ${a.meta.keyword} (${countryLabel(a.meta.country)})`,
    },
  });
  doc.registerFont("regular", fontBuffer(regularFont));
  doc.registerFont("semibold", fontBuffer(semiboldFont));
  doc.registerFont("bold", fontBuffer(boldFont));

  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const r = new Renderer(doc, a, opts.savedAt ?? a.meta.analyzedAt);
  r.render();
  doc.end();
  return done;
}

class Renderer {
  y = 0;
  constructor(
    private doc: Doc,
    private a: Analysis,
    private date: string,
  ) {}

  render() {
    this.coverHeader();
    this.verdict();
    this.scores();
    this.buyerQuestions();
    this.pricingAndCompetition();
    this.listingKit();
    this.recommendations();
    this.topProducts();
    this.news();
    this.footers();
  }

  // ================================================
  // LAYOUT HELPERS
  // ================================================

  /** Starts a new page when `h` points won't fit. */
  ensure(h: number) {
    if (this.y + h <= BOTTOM) return;
    this.doc.addPage();
    this.pageHeader();
  }

  text(
    s: string,
    x: number,
    y: number,
    o: { font?: string; size?: number; color?: string; width?: number; align?: "left" | "right" | "center"; lineGap?: number; link?: string; characterSpacing?: number } = {},
  ) {
    const { doc } = this;
    doc
      .font(o.font ?? "regular")
      .fontSize(o.size ?? 10)
      .fillColor(o.color ?? INK);
    doc.text(clean(s), x, y, {
      width: o.width,
      align: o.align,
      lineGap: o.lineGap ?? 2,
      link: o.link,
      underline: false,
      characterSpacing: o.characterSpacing,
    });
    return doc.y;
  }

  height(s: string, width: number, font = "regular", size = 10, lineGap = 2) {
    this.doc.font(font).fontSize(size);
    return this.doc.heightOfString(clean(s), { width, lineGap });
  }

  sectionTitle(title: string) {
    this.ensure(60);
    this.y += 8;
    this.doc.rect(M, this.y + 2, 3, 14).fill(ELECTRIC);
    this.text(title, M + 10, this.y, { font: "bold", size: 14 });
    this.y += 26;
  }

  overline(s: string, x: number, y: number, color = MUTED) {
    this.text(s.toUpperCase(), x, y, { font: "semibold", size: 7.5, color, characterSpacing: 0.8 });
  }

  bullets(items: string[], x = M, width = W, color = SKY) {
    for (const item of items) {
      const h = this.height(item, width - 14);
      this.ensure(h + 6);
      this.doc.circle(x + 3, this.y + 6, 2.2).fill(color);
      this.text(item, x + 14, this.y, { width: width - 14 });
      this.y += h + 6;
    }
  }

  /** Score ring: track, arc for the value, number in the middle. */
  ring(cx: number, cy: number, radius: number, value: number, stroke: number, size: number) {
    const { doc } = this;
    const v = Math.max(0, Math.min(100, Math.round(value)));
    doc.circle(cx, cy, radius).lineWidth(stroke).strokeColor(TRACK).stroke();
    if (v > 0) {
      const start = -Math.PI / 2;
      const end = start + (Math.PI * 2 * Math.min(v, 99.9)) / 100;
      const sx = cx + radius * Math.cos(start);
      const sy = cy + radius * Math.sin(start);
      const ex = cx + radius * Math.cos(end);
      const ey = cy + radius * Math.sin(end);
      const large = end - start > Math.PI ? 1 : 0;
      doc
        .path(`M ${sx} ${sy} A ${radius} ${radius} 0 ${large} 1 ${ex} ${ey}`)
        .lineWidth(stroke)
        .lineCap("round")
        .strokeColor(v >= 60 ? ELECTRIC : SKY)
        .stroke();
      doc.lineCap("butt");
    }
    this.text(String(v), cx - radius, cy - size * 0.62, { font: "bold", size, width: radius * 2, align: "center" });
  }

  /** The Oraken mark, drawn from the same geometry as <OrakenMark>. `bg` paints the O's counter. */
  mark(x: number, y: number, width: number, oColor: string, bg: string) {
    const { doc } = this;
    const k = width / 380;
    doc.save();
    doc.translate(x, y).scale(k).translate(-345, -830);
    doc.save();
    doc.rotate(22, { origin: [470, 1050] });
    doc.ellipse(470, 1050, 118, 23).lineWidth(19).strokeColor(SKY).stroke();
    doc.restore();
    doc.save();
    doc.rotate(32, { origin: [505, 992] });
    doc.ellipse(505, 992, 112, 48).lineWidth(35).strokeColor(ELECTRIC).stroke();
    doc.restore();
    doc.circle(585, 968, 131).fill(bg); // rings never show inside the O
    doc.circle(585, 968, 109).lineWidth(44).strokeColor(oColor).stroke();
    doc.restore();
  }

  // ================================================
  // HEADERS AND FOOTERS
  // ================================================

  coverHeader() {
    const { doc, a } = this;
    doc.rect(0, 0, PAGE.w, 76).fill(INK);
    this.mark(M, 22, 44, "#FFFFFF", INK);
    this.text("Oraken", M + 54, 29, { font: "semibold", size: 15, color: "#FFFFFF" });
    this.text("Market report", PAGE.w - M - 200, 24, { font: "semibold", size: 10, color: "#FFFFFF", width: 200, align: "right" });
    this.text(formatDate(this.date), PAGE.w - M - 200, 39, { size: 9, color: "#9AA3AD", width: 200, align: "right" });

    this.y = 104;
    this.overline(`Market report · ${countryLabel(a.meta.country)}`, M, this.y, ELECTRIC);
    this.y += 14;
    this.y = this.text(a.meta.keyword, M, this.y, { font: "bold", size: 28, width: W, lineGap: 0 }) + 14;
  }

  pageHeader() {
    const { doc, a } = this;
    this.mark(M, 26, 26, INK, "#FFFFFF");
    this.text("Oraken", M + 32, 29, { font: "semibold", size: 9 });
    this.text(`${a.meta.keyword} · ${countryLabel(a.meta.country)}`, PAGE.w - M - 300, 29, {
      size: 9,
      color: MUTED,
      width: 300,
      align: "right",
    });
    doc.moveTo(M, 52).lineTo(PAGE.w - M, 52).lineWidth(0.5).strokeColor(LINE).stroke();
    this.y = 68;
  }

  footers() {
    const { doc } = this;
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const y = PAGE.h - 36;
      doc.moveTo(M, y - 8).lineTo(PAGE.w - M, y - 8).lineWidth(0.5).strokeColor(LINE).stroke();
      this.text(`${DISCLAIMER} Prices and search data from Google · News from thousands of publishers · Figures as of the time of analysis.`, M, y, {
        size: 7.5,
        color: MUTED,
        width: W - 80,
      });
      this.text(`${i + 1} / ${range.count}`, PAGE.w - M - 80, y, { size: 7.5, color: MUTED, width: 80, align: "right" });
    }
  }

  // ================================================
  // SECTIONS
  // ================================================

  verdict() {
    const { doc, a } = this;
    const rec = a.recommendations;
    const summary = verdictSummary(a);
    const sentence = summary.slice(rec.action.length + 2);
    const conf = dataConfidence(a);
    const ringSize = 96;
    const textW = W - ringSize - 56;
    const sentenceH = this.height(sentence, textW, "bold", 15, 3);
    const boxH = Math.max(ringSize + 40, 24 + 22 + 10 + sentenceH + 14 + 14 + 14 + 14 + 18);
    const top = this.y;
    doc.roundedRect(M, top, W, boxH, 12).fill(MIST);

    // Action pill
    const pill = { ENTER: [ELECTRIC, "#FFFFFF"], WAIT: [ICE, INK], AVOID: [INK, "#FFFFFF"] }[rec.action];
    doc.font("bold").fontSize(10);
    const pw = doc.widthOfString(rec.action) + 22;
    doc.roundedRect(M + 20, top + 20, pw, 22, 11).fill(pill[0]);
    this.text(rec.action, M + 20, top + 26, { font: "bold", size: 10, color: pill[1], width: pw, align: "center" });
    this.text(`${titleCase(rec.riskLevel)} risk · ${conf.level} data confidence`, M + 30 + pw, top + 26, {
      font: "semibold",
      size: 9,
      color: MUTED,
    });

    const y = this.text(sentence, M + 20, top + 52, { font: "bold", size: 15, width: textW, lineGap: 3 }) + 8;
    const y2 = this.text(dataConfidenceSentence(conf), M + 20, y, { size: 9, color: MUTED, width: textW }) + 2;
    this.text(DISCLAIMER, M + 20, y2, { font: "semibold", size: 9, color: MUTED, width: textW });

    const cx = M + W - 20 - ringSize / 2;
    const cy = top + boxH / 2 - 6;
    this.ring(cx, cy, ringSize / 2 - 6, a.nicheAnalysis.scores.overall, 9, 26);
    this.text("Overall score", cx - 50, cy + ringSize / 2 + 2, { size: 8, color: MUTED, width: 100, align: "center" });

    this.y = top + boxH + 18;

    // Which sources answered, and when; then what any missing one means for the verdict.
    const sources = reportSources(a.meta);
    const keys: SourceKey[] = ["shopping", "search", "news"];
    const line = keys
      .map((k) => {
        const { what, via } = SOURCE_INFO[k];
        return `${what} via ${via}, ${sources[k].ok ? `checked ${formatDateTime(sources[k].checkedAt)}` : "unavailable"}`;
      })
      .join(" · ");
    this.y = this.text(line, M, this.y, { size: 8, color: MUTED, width: W }) + 10;
    const missing = missingSourceNotices(sources);
    if (missing.length) {
      this.overline("Missing data", M, this.y);
      this.y += 14;
      this.bullets(missing);
      this.y += 6;
    }

    if (rec.reasoning.length) {
      this.overline("Why this verdict", M, this.y);
      this.y += 14;
      this.bullets(rec.reasoning.slice(0, 5));
      this.y += 6;
    }
  }

  scores() {
    const { a } = this;
    const n = a.nicheAnalysis;
    const s = n.scores;
    const competitionEase = n.explain || n.factors ? 100 - s.competition : s.competition;
    const sent = a.sentimentAnalysis;
    const articles = sent.distribution.positive + sent.distribution.neutral + sent.distribution.negative;
    const tiles: [string, number | null, string][] = [
      ["Overall", s.overall, "Combined health"],
      ["Opportunity", s.opportunity, "Entry potential"],
      ["Demand", s.demand, "Search interest"],
      ["Competition", competitionEase, "Higher = easier"],
      ["Price health", s.priceHealth, "Margin potential"],
      ["Sentiment", articles ? Math.round((sent.score + 1) * 50) : null, articles ? "News tone" : "No news yet"],
    ];

    this.sectionTitle("Market health");
    this.ensure(104);
    const gap = 8;
    const tw = (W - gap * 5) / 6;
    tiles.forEach(([title, value, hint], i) => {
      const x = M + i * (tw + gap);
      this.doc.roundedRect(x, this.y, tw, 96, 8).fill(MIST);
      if (value === null) {
        this.doc.circle(x + tw / 2, this.y + 30, 18).lineWidth(5).strokeColor(TRACK).stroke();
        this.text("-", x, this.y + 23, { font: "bold", size: 11, color: MUTED, width: tw, align: "center" });
      } else {
        this.ring(x + tw / 2, this.y + 30, 18, value, 5, 11);
      }
      this.text(title, x, this.y + 58, { font: "semibold", size: 9, width: tw, align: "center" });
      this.text(hint, x, this.y + 72, { size: 7.5, color: MUTED, width: tw, align: "center" });
    });
    this.y += 112;
  }

  stat(x: number, y: number, w: number, label: string, value: string, hint?: string) {
    this.overline(label, x, y);
    this.text(value, x, y + 12, { font: "bold", size: 15, width: w });
    if (hint) this.text(hint, x, y + 32, { size: 8, color: MUTED, width: w });
  }

  pricingAndCompetition() {
    const { doc, a } = this;
    const p = a.nicheAnalysis.pricing;
    const c = a.nicheAnalysis.competition;
    const colW = (W - 24) / 2;
    const left = M;
    const right = M + colW + 24;

    this.ensure(300);
    const top = this.y + 8;
    doc.rect(left, top + 2, 3, 14).fill(ELECTRIC);
    this.text("Price intelligence", left + 10, top, { font: "bold", size: 14 });
    doc.rect(right, top + 2, 3, 14).fill(ELECTRIC);
    this.text("Competition", right + 10, top, { font: "bold", size: 14 });
    const y = top + 28;

    // ---- pricing ----
    const cur = p.currency;
    const range = priceRange(p.priceDispersion);
    const half = colW / 2 - 6;
    this.stat(left, y, half, "Listed prices", `${cur}${p.min} to ${cur}${p.max}`, `Average ${cur}${p.avg}`);
    this.stat(left + half + 12, y, half, "Suggested entry", `${cur}${p.suggestedEntry}`, "Cheaper than 3 in 4 listings");
    this.stat(left, y + 52, colW, "Price range", range.label, range.hint);

    // tier bars
    const tiers: [string, number][] = [
      ["Under 25", p.distribution.under25],
      ["25-50", p.distribution.tier25to50],
      ["50-100", p.distribution.tier50to100],
      ["100+", p.distribution.over100],
    ];
    const max = Math.max(1, ...tiers.map((t) => t[1]));
    let ty = y + 110;
    this.overline("Listings by price tier", left, ty);
    ty += 14;
    for (const [label, count] of tiers) {
      this.text(label, left, ty + 1, { size: 8.5, color: MUTED, width: 52 });
      const bw = colW - 52 - 30;
      doc.roundedRect(left + 52, ty + 2, bw, 8, 4).fill(TRACK);
      if (count > 0) doc.roundedRect(left + 52, ty + 2, Math.max(8, (bw * count) / max), 8, 4).fill(SKY);
      this.text(fmt(count), left + colW - 26, ty + 1, { font: "semibold", size: 8.5, width: 26, align: "right" });
      ty += 18;
    }

    // ---- competition ----
    this.stat(right, y, half, "Sellers", fmt(c.uniqueSellers), `unique of ${fmt(c.totalSellers)} listings`);
    this.stat(right + half + 12, y, half, "On big marketplaces", `${c.marketplaceDominance}%`, "of listings");
    this.stat(right, y + 52, half, "Top 3 sellers hold", `${c.top3Concentration}%`, "of listings");
    this.stat(right + half + 12, y + 52, half, "Review barrier", fmt(c.reviewBarrier), reviewHurdle(c.reviewBarrier));
    let cy = y + 110;
    if (c.topSellers.length) {
      this.overline("Who holds the listings", right, cy);
      cy += 14;
      for (const s of c.topSellers.slice(0, 5)) {
        this.text(s.name, right, cy + 1, { font: "semibold", size: 8.5, width: 90 });
        const bw = colW - 92 - 30;
        doc.roundedRect(right + 92, cy + 2, bw, 8, 4).fill(TRACK);
        doc.roundedRect(right + 92, cy + 2, Math.max(8, (bw * Math.min(100, s.share)) / 100), 8, 4).fill(ELECTRIC);
        this.text(`${s.share}%`, right + colW - 28, cy + 1, { font: "semibold", size: 8.5, width: 28, align: "right" });
        cy += 18;
      }
    }
    if (c.bigPlayerPresence.length) {
      cy += 4;
      cy = this.text(`Large sellers present: ${c.bigPlayerPresence.join(", ")}`, right, cy, { size: 8.5, color: MUTED, width: colW });
    }

    this.y = Math.max(ty, cy) + 16;
  }

  buyerQuestions() {
    const qs = this.a.nicheAnalysis.demand.buyerQuestions;
    const d = this.a.nicheAnalysis.demand;
    this.sectionTitle("Demand signals");
    this.ensure(60);
    const third = (W - 24) / 3;
    this.stat(M, this.y, third, "Keyword variations", fmt(d.keywordCount));
    this.stat(M + third + 12, this.y, third, "Buyer questions", fmt(d.questionCount));
    this.stat(M + (third + 12) * 2, this.y, third, "Search results", fmt(d.searchResultCount));
    this.y += 52;
    if (qs.length) {
      this.overline("Questions buyers ask. Answer them in your listing.", M, this.y);
      this.y += 14;
      for (const q of qs.slice(0, 6)) {
        const qh = this.height(q.question, W - 14, "semibold", 10);
        const sh = q.snippet ? this.height(q.snippet, W - 14, "regular", 8.5) : 0;
        this.ensure(qh + sh + 10);
        this.doc.circle(M + 3, this.y + 6, 2.2).fill(SKY);
        this.y = this.text(q.question, M + 14, this.y, { font: "semibold", width: W - 14 });
        if (q.snippet) this.y = this.text(q.snippet, M + 14, this.y + 1, { size: 8.5, color: MUTED, width: W - 14 });
        this.y += 7;
      }
    }
  }

  listingKit() {
    const kit = listingKit(this.a.nicheAnalysis);
    if (!kit.adHooks.length && !kit.contentAngles.length) return;
    this.sectionTitle("Listing kit");
    const groups: [string, string[]][] = [
      ["Ad hooks", kit.adHooks],
      ["Content angles", kit.contentAngles],
    ];
    for (const [label, items] of groups) {
      if (!items.length) continue;
      this.ensure(40);
      this.overline(label, M, this.y);
      this.y += 14;
      this.bullets(items.slice(0, 6));
      this.y += 4;
    }
  }

  recommendations() {
    const r = this.a.recommendations;
    if (r.warnings.length) {
      this.sectionTitle("Risk factors");
      this.bullets(r.warnings, M, W, INK);
    }
    if (r.opportunities.length) {
      this.sectionTitle("Opportunities");
      this.bullets(r.opportunities);
    }
    if (r.nextSteps.length) {
      this.sectionTitle("Next steps");
      r.nextSteps.forEach((step, i) => {
        const h = this.height(step, W - 28);
        this.ensure(h + 10);
        this.doc.circle(M + 9, this.y + 6, 9).fill(ELECTRIC);
        this.text(String(i + 1), M, this.y + 1.5, { font: "bold", size: 8.5, color: "#FFFFFF", width: 18, align: "center" });
        this.text(step, M + 28, this.y, { width: W - 28 });
        this.y += Math.max(h, 18) + 6;
      });
    }
  }

  topProducts() {
    const products = this.a.nicheAnalysis.topProducts;
    if (!products.length) return;
    this.ensure(150); // heading, header row and the first rows stay together
    this.sectionTitle("Top products by reviews");
    const cols = [
      { label: "Product", w: W - 290, align: "left" as const },
      { label: "Price", w: 60, align: "right" as const },
      { label: "Rating", w: 50, align: "right" as const },
      { label: "Reviews", w: 60, align: "right" as const },
      { label: "Seller", w: 120, align: "left" as const },
    ];
    const gap = 0;
    const drawRow = (cells: string[], header: boolean, link?: string) => {
      const h = Math.max(...cells.map((c, i) => this.height(c, cols[i].w - 8, header ? "semibold" : "regular", header ? 7.5 : 9)));
      this.ensure(h + 12);
      let x = M;
      cells.forEach((c, i) => {
        const isTitle = i === 0 && !header;
        this.text(header ? c.toUpperCase() : c, x + (cols[i].align === "right" ? 0 : 0), this.y + 5, {
          font: header ? "semibold" : isTitle && link ? "semibold" : "regular",
          size: header ? 7.5 : 9,
          color: header ? MUTED : isTitle && link ? ELECTRIC : INK,
          width: cols[i].w - 8,
          align: cols[i].align,
          link: isTitle ? link : undefined,
        });
        x += cols[i].w + gap;
      });
      this.y += h + 10;
      this.doc.moveTo(M, this.y).lineTo(M + W, this.y).lineWidth(0.5).strokeColor(LINE).stroke();
    };
    drawRow(cols.map((c) => c.label), true);
    for (const p of products) {
      drawRow(
        [p.title, p.price, p.rating ? `${p.rating} / 5` : "-", p.reviews != null ? fmt(p.reviews) : "-", p.source],
        false,
        p.link,
      );
    }
    if (products.some((p) => p.link)) {
      this.y += 6;
      this.text("Product names link to their listings.", M, this.y, { size: 8, color: MUTED });
      this.y += 14;
    }
  }

  news() {
    const s = this.a.sentimentAnalysis;
    const alerts = this.a.regulatoryAlerts;
    const total = s.distribution.positive + s.distribution.neutral + s.distribution.negative;
    if (total === 0 && !alerts.hasActiveAlerts) return;
    this.sectionTitle("News and alerts");
    if (total > 0) {
      this.ensure(40);
      const score = Math.round(s.score * 100);
      this.text(
        `Sentiment ${score > 0 ? "+" : ""}${score}% (${titleCase(s.trend)}) across ${fmt(total)} articles: ${s.distribution.positive} positive, ${s.distribution.neutral} neutral, ${s.distribution.negative} negative.`,
        M,
        this.y,
        { width: W },
      );
      this.y = this.doc.y + 8;
      const heads = [...s.topPositiveHeadlines.slice(0, 2), ...s.topNegativeHeadlines.slice(0, 2)];
      if (heads.length) this.bullets(heads);
    }
    for (const al of alerts.alerts.slice(0, 4)) {
      const line = `${titleCase(al.severity)}: ${al.title}`;
      const h = this.height(line, W, "semibold", 9.5);
      this.ensure(h + 10);
      this.y = this.text(line, M, this.y, { font: "semibold", size: 9.5, width: W, link: al.url || undefined }) + 6;
    }
  }
}

const dateFmt = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });
const dateTimeFmt = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });
/** "Dec 1, 2026, 3:04 PM UTC": the PDF has no viewer time zone to go by. */
function formatDateTime(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : `${dateTimeFmt.format(d)} UTC`;
}
function formatDate(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : dateFmt.format(d);
}
