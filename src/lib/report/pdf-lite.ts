import { missingText, pagesReadText, GROUP_PLAIN, plainCertainty, plainDetail, plainItem, SCORE_PLAIN, scoreColor, scoreLevel, scoreScale, scoreSentence, strongestFirst } from "./plain";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage, type RGB } from "pdf-lib";
import type { PublicReport } from "./public";

/**
 * The full audit as a PDF without a browser (pure JavaScript, pdf-lib). Used wherever headless Chromium is not
 * available, e.g. Vercel Hobby, so the plan's "full audit PDF by email" works on the free tier too.
 * Standard PDF fonts only cover Western European characters; anything else from the scanned site is replaced.
 */
const A4: [number, number] = [595.28, 841.89];
const M = 48; // page margin
const W = A4[0] - M * 2;
const C = {
  ink: rgb(0.12, 0.11, 0.15),
  body: rgb(0.29, 0.28, 0.34),
  muted: rgb(0.42, 0.4, 0.47),
  gold: rgb(0.93, 0.66, 0),
  goldText: rgb(0.72, 0.49, 0),
  wash: rgb(1, 0.98, 0.94),
  line: rgb(0.91, 0.89, 0.85),
  track: rgb(0.94, 0.91, 0.85),
  green: rgb(0.18, 0.75, 0.44),
  grey: rgb(0.79, 0.77, 0.72),
  dark: rgb(0.08, 0.08, 0.08),
  cream: rgb(0.95, 0.94, 0.91),
};

const REPLACE: Record<string, string> = { "\u2192": "->", "\u2190": "<-", "\u2713": "", "\u2715": "x", "\u00a0": " ", "\u2009": " ", "\u202f": " ", "\u200b": "" };

class Writer {
  page!: PDFPage;
  y = 0;
  private readonly charset: Set<number>;
  constructor(
    readonly doc: PDFDocument,
    readonly font: PDFFont,
    readonly bold: PDFFont,
    /** 1 = normal line spacing; slightly less when that saves an almost empty last page */
    readonly k = 1,
  ) {
    this.charset = new Set(font.getCharacterSet());
    this.newPage();
  }
  newPage() {
    this.page = this.doc.addPage(A4);
    this.y = A4[1] - M;
  }
  ensure(h: number) {
    if (this.y - h < M + 20) this.newPage();
  }
  /** Keep only characters the standard font can draw. */
  clean(s: string): string {
    let out = "";
    for (const ch of String(s ?? "").normalize("NFC").replace(/\s+/g, " ")) {
      const r = REPLACE[ch];
      if (r !== undefined) out += r;
      else out += this.charset.has(ch.codePointAt(0)!) ? ch : "?";
    }
    return out.trim();
  }
  wrap(text: string, size: number, font: PDFFont, width: number): string[] {
    const words = this.clean(text).split(" ").filter(Boolean);
    const lines: string[] = [];
    let cur = "";
    for (const w of words) {
      const next = cur ? `${cur} ${w}` : w;
      if (font.widthOfTextAtSize(next, size) <= width) cur = next;
      else {
        if (cur) lines.push(cur);
        // A single word longer than the line (e.g. a URL) is hard-cut.
        let word = w;
        while (font.widthOfTextAtSize(word, size) > width && word.length > 1) {
          let n = word.length;
          while (n > 1 && font.widthOfTextAtSize(word.slice(0, n), size) > width) n--;
          lines.push(word.slice(0, n));
          word = word.slice(n);
        }
        cur = word;
      }
    }
    if (cur) lines.push(cur);
    return lines;
  }
  text(text: string, o: { size?: number; font?: PDFFont; color?: RGB; x?: number; width?: number; gap?: number; lineHeight?: number } = {}) {
    const size = o.size ?? 10;
    const font = o.font ?? this.font;
    const lh = (o.lineHeight ?? size * 1.45) * this.k;
    for (const line of this.wrap(text, size, font, o.width ?? W)) {
      this.ensure(lh);
      this.page.drawText(line, { x: o.x ?? M, y: this.y - size, size, font, color: o.color ?? C.body });
      this.y -= lh;
    }
    this.y -= (o.gap ?? 0) * this.k;
  }
  rule(color = C.line, thickness = 0.8) {
    this.page.drawLine({ start: { x: M, y: this.y }, end: { x: M + W, y: this.y }, thickness, color });
  }
  heading(text: string, eyebrow?: string) {
    this.ensure(60);
    this.y -= 14 * this.k;
    if (eyebrow) this.text(eyebrow.toUpperCase(), { size: 7.5, font: this.bold, color: C.goldText, gap: 2 });
    this.text(text, { size: 15, font: this.bold, color: C.ink, gap: 6 });
  }
}

/** "#d92d20" (from scoreColor) -> pdf-lib colour */
function hex(h: string): RGB {
  const n = parseInt(h.slice(1), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

function scoreRing(w: Writer, cx: number, cy: number, r: number, score: number) {
  const ring = hex(scoreColor(score).stroke); // this exact score's colour, as on screen
  w.page.drawCircle({ x: cx, y: cy, size: r, borderColor: C.track, borderWidth: 9 });
  const t = Math.max(0, Math.min(100, score)) / 100;
  if (t >= 0.999) w.page.drawCircle({ x: cx, y: cy, size: r, borderColor: ring, borderWidth: 9 });
  else if (t > 0) {
    // SVG path coordinates: origin at the centre, y grows downwards; start at 12 o'clock, clockwise.
    const a = t * 2 * Math.PI;
    const ex = r * Math.sin(a);
    const ey = -r * Math.cos(a);
    w.page.drawSvgPath(`M 0 ${-r} A ${r} ${r} 0 ${t > 0.5 ? 1 : 0} 1 ${ex.toFixed(2)} ${ey.toFixed(2)}`, { x: cx, y: cy, borderColor: ring, borderWidth: 9 });
  }
  const s = String(score);
  w.page.drawText(s, { x: cx - w.bold.widthOfTextAtSize(s, 26) / 2, y: cy - 6, size: 26, font: w.bold, color: C.ink });
  w.page.drawText("/ 100", { x: cx - w.font.widthOfTextAtSize("/ 100", 8) / 2, y: cy - 19, size: 8, font: w.font, color: C.muted });
}

/**
 * The closing box must not sit alone on an almost empty page: first try slightly tighter lines; if that is not enough,
 * the last idea moves to the last page with it.
 */
export async function renderAuditPdfLite(r: PublicReport, opts: { reportUrl?: string } = {}): Promise<Buffer> {
  for (const k of [1, 0.95, 0.9, 0.86]) {
    const { pdf, closingAlone } = await draw(r, opts, k, false);
    if (!closingAlone) return pdf;
  }
  return (await draw(r, opts, 1, true)).pdf;
}

async function draw(r: PublicReport, opts: { reportUrl?: string }, k: number, moveLastCard: boolean): Promise<{ pdf: Buffer; closingAlone: boolean }> {
  const doc = await PDFDocument.create();
  doc.setTitle(`AI Integration Readiness Audit - ${r.host}`);
  doc.setAuthor("Encircle Technologies");
  doc.setCreator("Encircle AI Integration Readiness Checker");
  const w = new Writer(doc, await doc.embedFont(StandardFonts.Helvetica), await doc.embedFont(StandardFonts.HelveticaBold), k);
  const rd = r.readiness;
  const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(new Date(r.completedAt ?? r.createdAt));

  // Header
  w.page.drawText("ENCIRCLE", { x: M, y: w.y - 14, size: 15, font: w.bold, color: C.ink });
  w.page.drawText("TECHNOLOGIES", { x: M + w.bold.widthOfTextAtSize("ENCIRCLE ", 15), y: w.y - 14, size: 15, font: w.font, color: C.goldText });
  w.page.drawText(date, { x: M + W - w.font.widthOfTextAtSize(date, 9), y: w.y - 12, size: 9, font: w.font, color: C.muted });
  w.y -= 26;
  w.rule(C.gold, 1.6);
  w.y -= 18;
  w.text("YOUR AI READINESS REPORT", { size: 8, font: w.bold, color: C.goldText, gap: 2 });
  w.text(r.businessName ?? r.host, { size: 22, font: w.bold, color: C.ink, lineHeight: 26, gap: 2 });
  w.text(`${r.host} · ${pagesReadText(r.pagesAnalysed, r.sitemap)}${r.objectiveLabel ? ` · Your goal: ${r.objectiveLabel.toLowerCase()}` : ""}`, { size: 9, color: C.muted, gap: 4 });

  // Score
  w.heading("Your AI readiness score", "Checked by our software");
  if (rd) {
    const boxH = 118;
    w.ensure(boxH + 10);
    const top = w.y;
    w.page.drawRectangle({ x: M, y: top - boxH, width: W, height: boxH, color: C.wash, borderColor: rgb(0.95, 0.86, 0.63), borderWidth: 0.8 });
    scoreRing(w, M + 62, top - boxH / 2, 38, rd.score);
    w.y = top - 18;
    const tx = M + 124;
    const tw = W - 140;
    w.text(`${scoreScale(rd.score).heading} · ${rd.score}/100`, { x: tx, width: tw, size: 14, font: w.bold, color: hex(scoreColor(rd.score).stroke), gap: 2 });
    w.text(scoreScale(rd.score).summary, { x: tx, width: tw, size: 9.5, gap: 4 });
    w.text("How easily AI features can be added to the website you already have, without a rebuild. Worked out from what we found on your site, never guessed by AI.", { x: tx, width: tw, size: 8, color: C.muted });
    w.y = top - boxH - 14;
    for (const c of strongestFirst(rd.components)) {
      w.ensure(46);
      const label = w.clean(SCORE_PLAIN[c.key]?.label ?? c.label);
      const pts = `${scoreLevel(c.points, c.max).word} · ${c.points} of ${c.max}`;
      w.page.drawText(label, { x: M, y: w.y - 10, size: 10, font: w.bold, color: C.ink });
      w.page.drawText(pts, { x: M + W - w.bold.widthOfTextAtSize(pts, 10), y: w.y - 10, size: 10, font: w.bold, color: C.ink });
      w.y -= 16;
      w.page.drawRectangle({ x: M, y: w.y - 4, width: W, height: 4, color: C.track });
      w.page.drawRectangle({ x: M, y: w.y - 4, width: (W * c.points) / c.max, height: 4, color: hex(scoreColor(Math.round((c.points / c.max) * 100)).stroke) });
      w.y -= 10;
      w.text(scoreSentence(c), { size: 9, color: C.body, gap: 6 });
    }
  } else {
    w.text("The score could not be calculated for this scan.", { color: C.muted });
  }

  // Signals
  w.heading("What we found on your site", "Checked by our software · public pages only");
  for (const g of rd?.signals ?? []) {
    w.ensure(16 + g.items.length * 15); // a group is not split over two pages
    w.text((GROUP_PLAIN[g.key] ?? g.label).toUpperCase(), { size: 8, font: w.bold, color: C.muted, gap: 1 });
    for (const it of g.items) {
      w.ensure(14);
      const found = it.status === "found";
      w.page.drawCircle({ x: M + 4, y: w.y - 6, size: 2.6, color: found ? C.green : C.grey });
      const cert = found && it.certainty && it.certainty !== "confirmed" ? ` (${plainCertainty(it.certainty)})` : "";
      w.text(`${plainItem(it.label)}${it.detail ? ` · ${plainDetail(it.detail)}` : ""}${cert}${found ? "" : ` ${missingText(it.label)}`}`, { x: M + 14, width: W - 14, size: 9.5, color: found ? C.ink : C.muted });
    }
    w.y -= 6;
  }

  // Feature cards
  const source = r.cards.some((c) => c.source === "ai") ? "Suggested by AI, checked against your site" : "Suggested by our rules, checked against your site";
  w.heading("AI ideas that fit your website", source);
  if (!r.cards.length) {
    w.text(r.ideasUnfinished ? "The AI ideas did not finish in time for this scan. Please scan the website again to get them." : "We didn't find an AI idea we could back up with what's on your public pages yet. That's an honest result: we only suggest what the evidence supports. Our team can look deeper with you.");
  }
  r.cards.forEach((c, i) => {
    if (moveLastCard && i > 0 && i === r.cards.length - 1) w.newPage();
    w.ensure(120);
    w.y -= 4;
    w.rule();
    w.y -= 12;
    const n = String(i + 1);
    w.page.drawCircle({ x: M + 10, y: w.y - 8, size: 10, color: C.gold });
    w.page.drawText(n, { x: M + 10 - w.bold.widthOfTextAtSize(n, 8) / 2, y: w.y - 11, size: 8, font: w.bold, color: C.ink });
    w.text(c.title, { x: M + 28, width: W - 28, size: 12, font: w.bold, color: C.ink, gap: 1 });
    w.text(`${c.effortLabel} · ${c.connectionLabel}${c.matchesObjective ? " · Matches your goal" : ""}`, { x: M + 28, width: W - 28, size: 8.5, color: C.goldText, gap: 6 });
    const sections: [string, string][] = [
      ["What it does", c.whatItDoes],
      ["What you gain", c.businessValue],
      ["How we'd add it", c.howWeAddIt],
    ];
    for (const [h, body] of sections) {
      w.text(h.toUpperCase(), { x: M + 28, width: W - 28, size: 7.5, font: w.bold, color: C.muted });
      w.text(body, { x: M + 28, width: W - 28, size: 9.5, color: C.body, gap: 4 });
    }
    if (c.basedOn.length) w.text(`Why we suggest this: ${c.basedOn.map((b) => b.text).join(" · ")}`, { x: M + 28, width: W - 28, size: 8.5, color: C.muted, gap: 4 });
  });

  // Call to action
  const ctaLines = w.wrap(`Ask the Encircle team for a free live demo${opts.reportUrl ? `: ${opts.reportUrl}` : ", or reply to the email this report came with."}`, 9.5, w.font, W - 32);
  const ctaH = 34 + ctaLines.length * 14;
  const pagesBefore = doc.getPageCount();
  w.ensure(ctaH + 70); // the box and the note below it stay together
  // "Alone" also covers a line or two of the last idea spilling over above the box.
  const closingAlone = doc.getPageCount() > pagesBefore || (pagesBefore > 1 && w.y > A4[1] - M - 90);
  w.y -= 16;
  w.page.drawRectangle({ x: M, y: w.y - ctaH, width: W, height: ctaH, color: C.dark });
  w.page.drawText(w.clean("Want to see one of these working on your site?"), { x: M + 16, y: w.y - 22, size: 12, font: w.bold, color: rgb(1, 1, 1) });
  ctaLines.forEach((l, i) => w.page.drawText(l, { x: M + 16, y: w.y - 40 - i * 14, size: 9.5, font: w.font, color: C.cream }));
  w.y -= ctaH + 16;

  w.text(
    "These ideas are based only on your public pages, so think of them as a strong starting point, not a full audit. We never log in or change anything on your site. Every idea is tied to something we actually found; anything we couldn't back up was left out.",
    { size: 8, color: C.muted },
  );

  // Footer on every page
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    const f = `Encircle Technologies · AI Integration Readiness Audit · ${w.clean(r.host)} · page ${i + 1} of ${pages.length}`;
    p.drawText(f, { x: M, y: 24, size: 7.5, font: w.font, color: C.muted });
  });
  return { pdf: Buffer.from(await doc.save()), closingAlone };
}
