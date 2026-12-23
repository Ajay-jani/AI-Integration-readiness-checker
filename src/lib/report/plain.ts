/**
 * Plain-language wording for everything a visitor reads (screen, PDF, printable audit). The numbers and findings
 * still come from the fixed rules (readiness.ts, detect engine); this file only says them in everyday words.
 * Technical wording stays in /admin for the team.
 */

/** The five parts of the readiness score: a plain name, and one sentence per level. */
export const SCORE_PLAIN: Record<string, { label: string; strong: string; partial: string; none: string }> = {
  platform_api: {
    label: "Your platform can connect to AI tools",
    strong: "Your site runs on a platform with ready-made ways to connect new features.",
    partial: "We found some ways to connect new features, but not all of them are confirmed.",
    none: "We couldn't confirm how your platform connects to other tools. A quick call would clear this up.",
  },
  embeddable: {
    label: "Room to add AI widgets",
    strong: "Your site already runs add-ons, so adding an AI widget is routine.",
    partial: "Adding a widget should be possible with a little setup.",
    none: "We saw few add-ons, so a widget may need some extra setup.",
  },
  webhooks: {
    label: "Forms and tools that can trigger automation",
    strong: "Your forms or tools can pass information on automatically.",
    partial: "Some of your forms or tools could pass information on, with light setup.",
    none: "We didn't find forms or tools that pass information on automatically yet.",
  },
  structured_content: {
    label: "Content AI can read easily",
    strong: "Your pages are well organised and labelled, so AI can use them reliably.",
    partial: "Your content is partly organised. A little tidying would help AI use it.",
    none: "Your content isn't labelled in a way AI can easily use yet.",
  },
  touchpoints: {
    label: "Places where visitors already interact",
    strong: "Visitors already search, ask or fill in forms, so AI has natural places to help.",
    partial: "There are a few places where AI could help your visitors.",
    none: "We found few places where visitors interact, such as search or forms.",
  },
};

/**
 * Status of one score part. Word and colour follow the same red/orange/green scale as the score and the bars
 * (percentage of the part's points); the sentence uses its own cut-offs so "found some" is never called "none".
 */
export function scoreLevel(points: number, max: number) {
  const pct = max ? Math.round((points / max) * 100) : 0;
  const scale = scoreScale(pct).key;
  const word = pct === 0 ? "Not seen" : scale === "very_good" ? "Strong" : scale === "good" ? "Good" : scale === "moderate" ? "Partly there" : "Low";
  const tone = scale === "low" ? ("error" as const) : scale === "moderate" ? ("warning" as const) : ("success" as const);
  const key = pct >= 80 ? ("strong" as const) : pct >= 35 ? ("partial" as const) : ("none" as const);
  return { word, tone, key };
}

/** Share of a score part's points, 0-100. */
export const partPercent = (c: { points: number; max: number }) => (c.max ? Math.round((c.points / c.max) * 100) : 0);

/** Score parts, strongest first (by share of their points, so the bars go from long to short). */
export function strongestFirst<T extends { points: number; max: number }>(parts: T[]): T[] {
  return [...parts].sort((a, b) => partPercent(b) - partPercent(a) || b.points - a.points);
}

/** One plain sentence for a score part (falls back to the rule's own reason for an unknown key). */
export function scoreSentence(c: { key: string; points: number; max: number; reasons: string[] }) {
  const plain = SCORE_PLAIN[c.key];
  return plain ? plain[scoreLevel(c.points, c.max).key] : c.reasons.join(" ");
}

export const GROUP_PLAIN: Record<string, string> = {
  platform: "Website platform",
  chat_support: "Chat & help",
  search_forms: "Search & forms",
  structured_data: "Organised content",
};

/** Technology names (WordPress, Shopify…) stay as they are; only the few technical labels are reworded. */
const ITEM_PLAIN: Record<string, string> = {
  "Structured data (schema.org)": "Content labelled for search engines",
  "XML sitemap": "Sitemap (a list of your pages)",
  "Platform not identified publicly": "Not identified from public pages",
  "No chat or support widget": "No chat or help widget",
  "AI assistant wording (unverified)": "Your site mentions AI",
};
export const plainItem = (label: string) => ITEM_PLAIN[label] ?? label;
export const plainDetail = (detail: string) => detail.replace(/\bURLs\b/, "pages").replace(/\b1 pages\b/, "1 page");

/** Shown after something we did not find. We read a selection of pages, so "not found" would claim too much. */
export const missingText = (label: string) => (/^(No |Platform not)/.test(label) ? "" : label === "XML sitemap" ? "- not found" : "- not seen on the pages we read");

/** "We read 50 key pages out of about 2,600". The total comes from the site's own page list; without one we don't guess. */
export function pagesReadText(read: number, sitemap: { urlCount: number; complete: boolean } | null): string {
  const plain = `We read ${read} page${read === 1 ? "" : "s"} of your public website`;
  if (!sitemap || sitemap.urlCount <= read) return plain;
  const step = sitemap.urlCount >= 1000 ? 100 : sitemap.urlCount >= 100 ? 10 : 1;
  // A minimum is rounded down, so "at least" stays true.
  const n = (sitemap.complete ? Math.round(sitemap.urlCount / step) : Math.floor(sitemap.urlCount / step)) * step;
  if (n <= read) return plain;
  return `We read ${read} key page${read === 1 ? "" : "s"} out of ${sitemap.complete ? (step === 1 ? "" : "about ") : "at least "}${n.toLocaleString("en-US")}`;
}

export const plainCertainty = (c: string | undefined) => (c === "inferred" ? "likely" : c === "possible" ? "possibly" : "");

/** "Your website runs on" fact, worded to match how sure the detection is (never claims more than the rules found). */
export function platformPhrase(item: { label: string; certainty?: string } | undefined): string {
  if (!item) return "Not identified from public pages";
  if (item.certainty === "possible") return `Possibly ${item.label} (not confirmed)`;
  if (item.certainty === "inferred") return `Most likely ${item.label}`;
  return item.label;
}

/**
 * Colour scale for the 0–100 readiness score, read like Google PageSpeed: red is low, green is high.
 * Display only: the score itself is computed by readiness.ts. Used by the ring, the bars, the PDF and emails.
 */
export interface ScoreScale {
  key: "low" | "moderate" | "good" | "very_good";
  range: string;
  label: string;
  heading: string;
  summary: string;
  /** fill colour (ring, bars) and a darker text colour that passes AA contrast on white */
  color: string;
  text: string;
  soft: string;
}
export const SCORE_SCALE: (ScoreScale & { min: number })[] = [
  { min: 90, key: "very_good", range: "90–100", label: "Very good", heading: "Very good readiness", color: "#0c8a4a", text: "#0b6b3a", soft: "#e3f6ea",
    summary: "Your website is very well set up for AI. Most ideas can be added quickly, using tools it already supports." },
  { min: 80, key: "good", range: "80–89", label: "Good", heading: "Good readiness", color: "#2fbf71", text: "#1e7a4a", soft: "#e6f5ec",
    summary: "Your website is well set up for AI. Most ideas can be added with little change." },
  { min: 50, key: "moderate", range: "50–79", label: "Moderate", heading: "Moderate readiness", color: "#f0700f", text: "#9a3f00", soft: "#fdece1",
    summary: "Several AI ideas can be added now. Some need a little preparation first." },
  { min: 0, key: "low", range: "0–49", label: "Needs groundwork", heading: "Needs groundwork", color: "#e5484d", text: "#b42318", soft: "#fdecec",
    summary: "AI can still help, but a few basics would make it much easier to add, such as clearer page structure and confirmed access to your platform." },
];
/**
 * Score colour: 20 fixed colours from red to green, used by every score ring, bar, heading, PDF and email.
 * Below 30 is pure red; 30-100 is split into 19 equal steps: orange (to 59), yellow-green (60s), light green (70s-80s).
 * True green starts at 90, so a middle score never looks like a warning or a top score.
 * `stroke` is the score's one colour: ring, big number and heading all use it, so they always match. It is deep enough
 * for large text (WCAG 3:1 on white and cream), which is why there is no bright yellow. `text` is a darker shade for
 * small text only (4.5:1). The comment on each row is the first score that uses it.
 */
const SCORE_COLORS: [stroke: string, text: string][] = [
  ["#ff0000", "#cc0000"], // 0-29 pure red
  ["#fa2400", "#c71600"], // 30
  ["#f53500", "#c52000"], // 34
  ["#f04400", "#c32a00"], // 38
  ["#ec5000", "#c13900"], // 42 orange
  ["#e85a00", "#bf4300"], // 45
  ["#e46200", "#b34a00"], // 49
  ["#e06800", "#a85000"], // 53
  ["#d97000", "#a05400"], // 57
  ["#6e9800", "#49770c"], // 60 yellow-green
  ["#689a00", "#47770c"], // 64
  ["#5f9b08", "#44780d"], // 68
  ["#569c10", "#40780e"], // 72
  ["#509b14", "#3c780f"], // 75 light green
  ["#4a9b18", "#387810"], // 79
  ["#429a1c", "#337811"], // 83
  ["#3a9820", "#2e7812"], // 87
  ["#129044", "#0e7619"], // 90 true green
  ["#0a8440", "#07731d"], // 94
  ["#00763a", "#006b20"], // 98
];
const RED_BELOW = 30;

/** Colour of a score (0–100) as hex, so the same value works in CSS, SVG, the PDF and email clients. */
export function scoreColor(score: number): { stroke: string; text: string } {
  const n = Math.max(0, Math.min(100, Math.round(score)));
  const steps = SCORE_COLORS.length - 1;
  const i = n < RED_BELOW ? 0 : 1 + Math.floor(((n - RED_BELOW) * steps) / (101 - RED_BELOW));
  const [stroke, text] = SCORE_COLORS[i];
  return { stroke, text };
}

export function scoreScale(score: number): ScoreScale {
  return SCORE_SCALE.find((s) => score >= s.min) ?? SCORE_SCALE[SCORE_SCALE.length - 1];
}
