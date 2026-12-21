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
  { min: 50, key: "moderate", range: "50–79", label: "Moderate", heading: "Moderate readiness", color: "#f0700f", text: "#9a3f00", soft: "#fdece1",
    summary: "Several AI ideas can be added now. Some need a little preparation first." },
  { min: 0, key: "low", range: "0–49", label: "Needs groundwork", heading: "Needs groundwork", color: "#e5484d", text: "#b42318", soft: "#fdecec",
    summary: "AI can still help, but a few basics would make it much easier to add, such as clearer page structure and confirmed access to your platform." },
];
/**
 * Score colour: one smooth scale from red to green, used by every score ring, bar, heading, PDF and email.
 * Every number is a step greener than the one before (no flat bands), so the ring visibly turns greener while it
 * counts up. Colours are mixed in OKLab, where equal steps look equal, which also keeps the middle of the scale a dark
 * olive instead of a bright yellow that would read as the brand gold (#eda800): no score comes closer to it than
 * 0.12 in OKLab (tested). `text` is a darker shade of the same colour, for numbers and headings on light backgrounds.
 */
const SCORE_STOPS: [score: number, hex: string][] = [
  [0, "#d92d20"], // red
  [45, "#ec5f12"], // orange
  [70, "#7da21c"], // yellow-green
  [85, "#1f9a4c"], // green
  [100, "#0a6b40"], // deep green
];

type Lab = [number, number, number];
const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

export function hexToOklab(hex: string): Lab {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => toLinear(v / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

function oklabToHex([L, A, B]: Lab): string {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  return "#" + rgb.map((c) => Math.round(Math.max(0, Math.min(1, toGamma(c))) * 255).toString(16).padStart(2, "0")).join("");
}

const STOPS_LAB = SCORE_STOPS.map(([n, hex]) => [n, hexToOklab(hex)] as const);

/** Colour of a score (0–100) as hex, so the same value works in CSS, SVG, the PDF and email clients. */
export function scoreColor(score: number): { stroke: string; text: string } {
  const n = Math.max(0, Math.min(100, Math.round(score)));
  let i = 0;
  while (i < STOPS_LAB.length - 2 && n > STOPS_LAB[i + 1][0]) i++;
  const [a, A] = STOPS_LAB[i];
  const [b, B] = STOPS_LAB[i + 1];
  const k = (n - a) / (b - a);
  const lab = A.map((v, j) => v + (B[j] - v) * k) as Lab;
  // text: same hue, darker (lower lightness, slightly less chroma) so it reads on cream and white
  const text: Lab = [Math.max(0.3, lab[0] - 0.17), lab[1] * 0.85, lab[2] * 0.85];
  return { stroke: oklabToHex(lab), text: oklabToHex(text) };
}

export function scoreScale(score: number): ScoreScale {
  return SCORE_SCALE.find((s) => score >= s.min) ?? SCORE_SCALE[SCORE_SCALE.length - 1];
}
