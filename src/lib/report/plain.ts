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
  const word = pct === 0 ? "Not found" : scale === "very_good" ? "Strong" : scale === "good" ? "Good" : scale === "moderate" ? "Partly there" : "Low";
  const tone = scale === "low" ? ("error" as const) : scale === "moderate" ? ("warning" as const) : ("success" as const);
  const key = pct >= 80 ? ("strong" as const) : pct >= 35 ? ("partial" as const) : ("none" as const);
  return { word, tone, key };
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
  { min: 50, key: "moderate", range: "50–79", label: "Moderate", heading: "Moderate readiness", color: "#f28c1e", text: "#9a4f00", soft: "#fdf0e1",
    summary: "Several AI ideas can be added now. Some need a little preparation first." },
  { min: 0, key: "low", range: "0–49", label: "Needs groundwork", heading: "Needs groundwork", color: "#e5484d", text: "#b42318", soft: "#fdecec",
    summary: "AI can still help, but a few basics would make it much easier to add, such as clearer page structure and confirmed access to your platform." },
];
/**
 * A distinct colour for every score from 0 to 100, for the ring as it counts up and for the bars.
 * Hue climbs from red to green; inside each band it moves step by step, so 41 and 47 differ, and 80+ is clearly
 * green. `text` is a darker shade of the same hue for the number, so it stays readable on the light background.
 */
const HUE_STOPS: [score: number, hue: number, light: number][] = [
  [0, 0, 47], [49, 20, 49], // red -> red-orange
  [50, 26, 49], [79, 44, 47], // orange -> amber
  [80, 108, 40], [89, 138, 38], // yellow-green -> green
  [90, 145, 34], [100, 152, 28], // green -> deep green
];
export function scoreColor(score: number): { stroke: string; text: string } {
  const n = Math.max(0, Math.min(100, Math.round(score)));
  let i = 0;
  while (i < HUE_STOPS.length - 2 && n > HUE_STOPS[i + 1][0]) i++;
  const [a, ha, la] = HUE_STOPS[i];
  const [b, hb, lb] = HUE_STOPS[i + 1];
  const k = b === a ? 0 : (n - a) / (b - a);
  // one decimal, so every number gets its own shade (whole degrees would repeat in the narrow red range)
  const hue = (ha + (hb - ha) * k).toFixed(1);
  const light = la + (lb - la) * k;
  return { stroke: `hsl(${hue} 82% ${light.toFixed(1)}%)`, text: `hsl(${hue} 85% ${Math.max(22, light - 16).toFixed(1)}%)` };
}

export function scoreScale(score: number): ScoreScale {
  return SCORE_SCALE.find((s) => score >= s.min) ?? SCORE_SCALE[SCORE_SCALE.length - 1];
}
