import { pageName } from "./public-names";

/**
 * Words and grouping for the team's scan workspace (/admin/scans/[id]). Everything here is worked out from saved,
 * verified findings: no new claims are made, they are only said the way a colleague would say them.
 */

/** Why an idea has its label. The rubric's reasons are written for the scoring log; several mean the same thing to a reader. */
const REASONS: [RegExp, string][] = [
  [/^(Technical feasibility below|Integration surface must|Integration point depends)/, "We still have to check how it connects to the client's website or systems."],
  [/^Integration surface confirmed/, "We know how it connects, the data is there, and the work and risk are manageable."],
  [/^Fewer than two/, "We saw only one sign of this on the website."],
  [/^Required data has not/, "We don't know yet if the client has the data it needs."],
  [/^Supporting statements are only weakly/, "The proof on the website is thin."],
  [/^Large implementation/, "It is a big build."],
  [/^High operational risk/, "A mistake would be costly, so a person must approve what it does."],
  [/^Low business value/, "It is a lot of work or risk for a small gain."],
  [/^High privacy exposure/, "It handles private data, and we don't know if that data is ready."],
];
export function plainReasons(reasons: string[]): string[] {
  const out = reasons.map((r) => {
    const q = r.match(/^(\d+) open questions/);
    return q ? `${q[1]} questions need an answer first.` : (REASONS.find(([re]) => re.test(r))?.[1] ?? r);
  });
  return [...new Set(out)];
}

export type Tone = "good" | "mid" | "bad" | "none";
/** Each rating as a word that makes sense on its own in a table cell, and whether it helps or hurts. */
const RATINGS: Record<string, { label: string; words: Record<string, [string, Tone]> }> = {
  businessValue: { label: "Value", words: { high: ["High", "good"], medium: ["Medium", "mid"], low: ["Low", "bad"] } },
  implementationEffort: { label: "Build size", words: { small: ["Small", "good"], medium: ["Medium", "mid"], large: ["Large", "bad"] } },
  integrationComplexity: { label: "Connecting it", words: { low: ["Easy", "good"], medium: ["Some work", "mid"], high: ["Hard", "bad"] } },
  dataReadiness: { label: "Data", words: { high: ["Ready", "good"], medium: ["Partly there", "mid"], low: ["Unknown", "bad"] } },
  operationalRisk: { label: "Risk", words: { low: ["Low", "good"], medium: ["Medium", "mid"], high: ["High", "bad"] } },
  privacySensitivity: { label: "Private data", words: { low: ["Little", "good"], medium: ["Some", "mid"], high: ["A lot", "bad"] } },
  runningCost: { label: "Monthly cost", words: { low: ["Low", "good"], medium: ["Medium", "mid"], high: ["High", "bad"] } },
};
export const RATING_KEYS = Object.keys(RATINGS);
export const ratingLabel = (key: string) => RATINGS[key]?.label ?? key;
export function ratingWord(key: string, rating: string | undefined): { word: string; tone: Tone } {
  const w = rating ? RATINGS[key]?.words[rating] : undefined;
  return w ? { word: w[0], tone: w[1] } : { word: "Not rated", tone: "none" };
}

/** What each kind of saved source is: [filter, name]. */
const KINDS: Record<string, [string, string]> = {
  http_header: ["Technology", "Server reply"],
  cookie: ["Technology", "Cookie"],
  script_src: ["Technology", "Script"],
  meta_tag: ["Technology", "Meta tag"],
  html_marker: ["Technology", "Page code"],
  link: ["Technology", "Link"],
  text_excerpt: ["Page text", "Text"],
  form: ["Forms", "Form"],
  structured_data: ["Site data", "Search engine data"],
  robots: ["Site data", "robots.txt"],
  sitemap: ["Site data", "Sitemap"],
  document_excerpt: ["Client files", "Client document"],
  user_context: ["Client files", "Note from the team"],
};

export type SavedSource = { ref: string; kind: string; location: string; excerpt: string; confidential: boolean };
export type SourceGroup = { id: string; refs: string[]; group: string; type: string; text: string; pages: { name: string; url: string | null }[]; uses: string[]; varies: boolean };

/** Headers whose value is new for every request: 25 different ids are still one fact. */
const PER_REQUEST = /^(x-vercel-id|x-request-id|x-amz-cf-id|x-amz-request-id|cf-ray|etag|date|age|expires|last-modified|content-length|set-cookie)$/i;

/** "Your home page" -> "Home page": the team reads this, not the site owner. */
export const sitePage = (url: string) => {
  const n = pageName(url).replace(/^Your /, "").replace("your site", "the site");
  return n.charAt(0).toUpperCase() + n.slice(1);
};

/**
 * The crawler saves a source for every page, so one header or one shared form becomes 25 rows. Here identical ones are
 * merged into one row that lists its pages, and each row says what in the report relies on it. Confidential text is
 * replaced before it can reach the browser, and confidential sources are never merged.
 */
export function groupSources(sources: SavedSource[], uses: Map<string, string[]>): SourceGroup[] {
  const map = new Map<string, SourceGroup>();
  for (const s of sources) {
    const [group, type] = KINDS[s.kind] ?? ["Other", s.kind.replace(/_/g, " ")];
    const header = s.kind === "http_header" ? s.excerpt.split(":")[0].trim() : "";
    const varies = PER_REQUEST.test(header);
    const key = s.confidential ? s.ref : `${s.kind}|${varies ? header.toLowerCase() : s.excerpt.replace(/\s+/g, " ").trim()}`;
    const url = s.confidential ? null : (s.location.match(/^https?:\/\/\S+/)?.[0] ?? null);
    const g = map.get(key) ?? { id: s.ref, refs: [], group, type, text: s.confidential ? "Private client document. The text is hidden here." : s.excerpt, pages: [], uses: [], varies };
    map.set(key, g);
    g.refs.push(s.ref);
    const page = { name: s.confidential ? "Private" : s.kind === "robots" ? "robots.txt" : s.kind === "sitemap" ? "Sitemap" : url ? sitePage(url) : s.location, url };
    if (!g.pages.some((p) => p.url === page.url && p.name === page.name)) g.pages.push(page);
    for (const u of uses.get(s.ref) ?? []) if (!g.uses.includes(u)) g.uses.push(u);
  }
  return [...map.values()];
}

export type IdeaPlan = {
  title: string;
  status: string;
  why: string[];
  proposedCapability: string;
  howItWorks: string;
  integrationPoint: string;
  currentProcess: string;
  requiredData: string[];
  requiredIntegrations: string[];
  dependencies: string[];
  openQuestions: string[];
  securityPrivacy: string;
  limitations: string;
};
const lines = (title: string, items: string[], mark = "-") => (items.length ? `\n## ${title}\n${items.map((x) => `${mark} ${x}`).join("\n")}\n` : "");

/** The build sheet as Markdown, for pasting into a ticket. Holds nothing about the person who asked for the scan. */
export function ideaTicket(site: string, i: IdeaPlan): string {
  return `# ${i.title}
Website: ${site}
Status: ${i.status}. ${i.why.join(" ")}

## What to build
${i.proposedCapability}

## How it works
${i.howItWorks}

## Where it goes in
${i.integrationPoint}

## Today
${i.currentProcess}
${lines("Data it needs", i.requiredData)}${lines("Connections", i.requiredIntegrations)}${lines("Before you start", i.dependencies, "- [ ]")}${lines("Ask the client", i.openQuestions, "- [ ]")}
## Take care
${[i.securityPrivacy, i.limitations].filter(Boolean).map((x) => `- ${x}`).join("\n")}
`;
}
