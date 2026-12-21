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

export function scoreLevel(points: number, max: number) {
  const ratio = max ? points / max : 0;
  if (ratio >= 0.75) return { word: "Strong", tone: "success" as const, key: "strong" as const };
  if (ratio >= 0.35) return { word: "Partly there", tone: "gold" as const, key: "partial" as const };
  return { word: ratio > 0 ? "Limited" : "Not found", tone: "neutral" as const, key: "none" as const };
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

/** The one-line verdict under the score, in everyday words (the band itself is set by readiness.ts). */
const BAND_PLAIN: Record<string, string> = {
  high: "Most AI ideas can be added quickly, using tools your website already supports.",
  moderate: "Several AI ideas can be added now. Some need a little preparation first.",
  groundwork: "AI can still help, but a few basics would make it much easier to add, such as clearer page structure and confirmed access to your platform.",
};
export const plainBandSummary = (r: { band?: string; bandSummary: string }) => (r.band && BAND_PLAIN[r.band]) || r.bandSummary;
