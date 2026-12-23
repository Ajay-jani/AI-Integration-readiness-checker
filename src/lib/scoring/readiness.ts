/**
 * Integration Readiness Score (0–100): how easily AI features can connect to the EXISTING site through APIs,
 * webhooks or embeddable components, without rewriting core systems. Computed only from signals detected
 * by code (src/lib/detect) - never by an AI model - so the same site gives the same score.
 *
 * Five components (max points): platform API access (30) · room for embeddable components (20) ·
 * webhook & automation hooks (15) · structured content AI can use (20) · existing touchpoints (15).
 * Changing any weight or rule = bump READINESS_VERSION and note it in docs/CHANGELOG.md.
 */
import { BOOKING_TOOLS } from "@/lib/detect/rules";

export const READINESS_VERSION = "readiness@1.1.1";

/**
 * Below this much readable text on all pages together (about two sentences) the site was not really read, for example
 * because its text only appears after scripts run. "No forms, no search" would then be a guess, so there is no score.
 */
export const MIN_READABLE_CHARS = 200;
export const enoughToScore = (textChars: number) => textChars >= MIN_READABLE_CHARS;

export interface ReadinessTech {
  key: string;
  label: string;
  category: string;
  certainty: string;
  refs: string[];
  /** Integration surface from the detection rule (e.g. "Shopify Admin & Storefront GraphQL APIs ..."). */
  integration?: string;
}
export interface ReadinessCap {
  key: string;
  label: string;
  certainty: string;
  refs: string[];
}
export interface ReadinessInput {
  technologies: ReadinessTech[];
  capabilities: ReadinessCap[];
  pages: { pageType: string; clientRenderedShell: boolean }[];
  /** complete !== true: the site has at least this many pages */
  sitemap: { found: boolean; urlCount: number; complete?: boolean; ref?: string };
  textChars: number;
}

export interface ReadinessComponent {
  key: "platform_api" | "embeddable" | "webhooks" | "structured_content" | "touchpoints";
  label: string;
  points: number;
  max: number;
  reasons: string[];
  refs: string[];
}
export type SignalStatus = "found" | "not_found";
export interface SignalItem {
  label: string;
  status: SignalStatus;
  detail?: string;
  certainty?: string;
  refs: string[];
}
export interface SignalGroup {
  key: "platform" | "chat_support" | "search_forms" | "structured_data";
  label: string;
  items: SignalItem[];
}
export interface Readiness {
  version: string;
  score: number;
  band: "high" | "moderate" | "groundwork";
  bandLabel: string;
  bandSummary: string;
  components: ReadinessComponent[];
  signals: SignalGroup[];
}

const STRONG = new Set(["confirmed", "inferred"]);
const PLATFORM_CATEGORIES = ["ecommerce", "cms", "headless_cms"];
const CUSTOM_STACK_CATEGORIES = ["framework", "backend_service", "language"];
/** Platforms with an app/plugin marketplace: AI features can usually be added as an installable app or plugin. */
const APP_ECOSYSTEM = new Set(["shopify", "wordpress", "woocommerce", "bigcommerce", "wix", "squarespace", "webflow", "magento", "hubspot-cms", "prestashop", "drupal", "joomla", "ghost", "framer"]);
const HELPDESKS = new Set(["zendesk", "freshdesk", "intercom", "gorgias"]);

/** "2,642", or "at least 20,000" when only part of a very large sitemap was read. */
export const sitemapCount = (s: { urlCount: number; complete?: boolean }) => `${s.complete ? "" : "at least "}${s.urlCount.toLocaleString("en-US")}`;

const uniq = (xs: string[]) => [...new Set(xs)];
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

export function computeReadiness(input: ReadinessInput): Readiness {
  const strong = input.technologies.filter((t) => STRONG.has(t.certainty));
  const inCat = (cats: string[], list = strong) => list.filter((t) => cats.includes(t.category));
  const cap = (k: string) => input.capabilities.find((c) => c.key === k && c.certainty !== "unknown");
  const names = (ts: ReadinessTech[]) => uniq(ts.map((t) => t.label)).slice(0, 3).join(", ");

  // ---- 1. Platform API access (30) ----
  const platform = inCat(PLATFORM_CATEGORIES).filter((t) => t.integration).sort((a, b) => (a.certainty === "confirmed" ? -1 : 1) - (b.certainty === "confirmed" ? -1 : 1))[0];
  const custom = inCat(CUSTOM_STACK_CATEGORIES);
  const possiblePlatform = input.technologies.find((t) => PLATFORM_CATEGORIES.includes(t.category) && t.certainty === "possible");
  const c1: ReadinessComponent = { key: "platform_api", label: "API access through the platform", max: 30, points: 6, reasons: [], refs: [] };
  if (platform) {
    c1.points = platform.certainty === "confirmed" ? 30 : 24;
    c1.reasons.push(`${platform.label} ${platform.certainty === "confirmed" ? "confirmed" : "likely"}: AI features can connect through ${platform.integration}.`);
    c1.refs = platform.refs.slice(0, 3);
  } else if (custom.length) {
    c1.points = 18;
    c1.reasons.push(`Custom web app (${names(custom)}): APIs for AI features can be added by your developers, with no platform lock-in.`);
    c1.refs = custom.flatMap((t) => t.refs).slice(0, 3);
  } else if (possiblePlatform) {
    c1.points = 14;
    c1.reasons.push(`${possiblePlatform.label} is possible but not confirmed, so the exact API route needs checking.`);
    c1.refs = possiblePlatform.refs.slice(0, 2);
  } else {
    c1.reasons.push("The platform could not be identified from public signals, so the API route needs a short technical check.");
  }

  // ---- 2. Room for embeddable components (20) ----
  const c2: ReadinessComponent = { key: "embeddable", label: "Room for embeddable components", max: 20, points: 0, reasons: [], refs: [] };
  const tagManager = inCat(["tag_manager"]);
  const widgets = inCat(["live_chat", "ai_assistant", "reviews_ugc", "forms_scheduling", "marketing_automation"]);
  const ecosystem = strong.filter((t) => APP_ECOSYSTEM.has(t.key));
  const analytics = inCat(["analytics"]);
  if (tagManager.length) {
    c2.points += 8;
    c2.reasons.push(`${names(tagManager)} is installed, so a widget can be added without a code release.`);
    c2.refs.push(...tagManager.flatMap((t) => t.refs));
  }
  if (ecosystem.length) {
    c2.points += 8;
    c2.reasons.push(`${names(ecosystem)} supports installable apps/plugins.`);
    c2.refs.push(...ecosystem.flatMap((t) => t.refs));
  }
  if (widgets.length) {
    c2.points += 6;
    c2.reasons.push(`The site already runs third-party widgets (${names(widgets)}), so embedding one more is a known pattern.`);
    c2.refs.push(...widgets.flatMap((t) => t.refs));
  }
  if (analytics.length) {
    c2.points += 3;
    c2.reasons.push(`Third-party scripts (${names(analytics)}) are already loaded.`);
    c2.refs.push(...analytics.flatMap((t) => t.refs));
  }
  if (!c2.reasons.length) c2.reasons.push("No managed third-party scripts were seen. A widget can still be added, but it needs a small site change.");
  c2.points = clamp(c2.points, 4, 20);

  // ---- 3. Webhook & automation hooks (15) ----
  const c3: ReadinessComponent = { key: "webhooks", label: "Webhook & automation hooks", max: 15, points: 0, reasons: [], refs: [] };
  const commerce = inCat(["ecommerce"]);
  const crm = inCat(["crm", "marketing_automation"]);
  const formTools = inCat(["forms_scheduling"]).filter((t) => !BOOKING_TOOLS.has(t.key)); // a booking tool is not a form with webhooks
  const helpdesk = strong.filter((t) => HELPDESKS.has(t.key));
  const payments = inCat(["payments"]);
  const leadForms = cap("lead_capture_forms");
  if (commerce.length) {
    c3.points += 7;
    c3.reasons.push(`${names(commerce)} sends order and product events (webhooks).`);
    c3.refs.push(...commerce.flatMap((t) => t.refs));
  }
  if (crm.length) {
    c3.points += 5;
    c3.reasons.push(`${names(crm)} can trigger and receive automations.`);
    c3.refs.push(...crm.flatMap((t) => t.refs));
  }
  if (formTools.length) {
    c3.points += 4;
    c3.reasons.push(`${names(formTools)} forms support webhooks.`);
    c3.refs.push(...formTools.flatMap((t) => t.refs));
  }
  if (helpdesk.length) {
    c3.points += 3;
    c3.reasons.push(`${names(helpdesk)} has an API for tickets and conversations.`);
    c3.refs.push(...helpdesk.flatMap((t) => t.refs));
  }
  if (leadForms) {
    c3.points += 3;
    c3.reasons.push("Enquiry forms can forward submissions to an AI step (webhook or email forwarding).");
    c3.refs.push(...leadForms.refs);
  }
  if (payments.length) {
    c3.points += 2;
    c3.refs.push(...payments.flatMap((t) => t.refs));
  }
  if (!c3.reasons.length) c3.reasons.push("No systems that emit events (store, CRM, form tool, helpdesk) were visible publicly.");
  c3.points = clamp(c3.points, 2, 15);

  // ---- 4. Structured content AI can use (20) ----
  const c4: ReadinessComponent = { key: "structured_content", label: "Structured content AI can use", max: 20, points: 0, reasons: [], refs: [] };
  const sd = cap("structured_data");
  const contentCaps: [string, number, string][] = [
    ["product_catalog", 4, "a product catalogue"],
    ["support_content", 4, "help/FAQ content"],
    ["content_library", 3, "a content library"],
    ["developer_docs", 3, "documentation"],
  ];
  if (sd) {
    c4.points += 6;
    c4.reasons.push("Structured data (schema.org) describes the content in a machine-readable way.");
    c4.refs.push(...sd.refs);
  }
  if (input.sitemap.found) {
    c4.points += 4;
    c4.reasons.push(`An XML sitemap lists ${sitemapCount(input.sitemap)} page(s), so content can be indexed reliably.`);
    if (input.sitemap.ref) c4.refs.push(input.sitemap.ref);
  }
  const found = contentCaps.filter(([k]) => cap(k));
  for (const [k, pts] of found) {
    c4.points += pts;
    c4.refs.push(...(cap(k)?.refs ?? []));
  }
  if (found.length) c4.reasons.push(`The site has ${found.map(([, , label]) => label).join(", ")} for AI to learn from.`);
  if (input.textChars >= 8000) c4.points += 3;
  else if (input.textChars >= 3000) c4.points += 1;
  const shell = input.pages.length > 0 && input.pages.filter((p) => p.clientRenderedShell).length > input.pages.length / 2;
  if (shell) {
    c4.points -= 5;
    c4.reasons.push("Most pages build their text with JavaScript, which makes content harder to reuse.");
  }
  if (!c4.reasons.length) c4.reasons.push("Little structured or reusable content was found.");
  c4.points = clamp(c4.points, 0, 20);

  // ---- 5. Existing touchpoints to plug into (15) ----
  const c5: ReadinessComponent = { key: "touchpoints", label: "Existing touchpoints to plug into", max: 15, points: 0, reasons: [], refs: [] };
  const chat = inCat(["live_chat", "ai_assistant"]);
  const touch: [string, number, string][] = [
    ["site_search", 4, "site search"],
    ["lead_capture_forms", 4, "enquiry forms"],
    ["online_checkout", 3, "checkout"],
    ["booking", 3, "booking"],
    ["customer_accounts", 2, "customer accounts"],
    ["email_capture", 1, "email sign-up"],
  ];
  const present = touch.filter(([k]) => cap(k));
  for (const [k, pts] of present) {
    c5.points += pts;
    c5.refs.push(...(cap(k)?.refs.slice(0, 2) ?? []));
  }
  if (chat.length) {
    c5.points += 4;
    c5.refs.push(...chat.flatMap((t) => t.refs).slice(0, 2));
  }
  const labels = [...present.map(([, , l]) => l), ...(chat.length ? [`chat (${names(chat)})`] : [])];
  c5.reasons.push(labels.length ? `AI can plug into what visitors already use: ${labels.join(", ")}.` : "No search, forms, chat or checkout were found for AI features to attach to.");
  c5.points = clamp(c5.points, 0, 15);

  const components = [c1, c2, c3, c4, c5].map((c) => ({ ...c, refs: uniq(c.refs).slice(0, 6) }));
  const score = Math.round(components.reduce((s, c) => s + c.points, 0));
  const band = score >= 75 ? "high" : score >= 50 ? "moderate" : "groundwork";
  const BAND = {
    high: ["High readiness", "Most AI features can plug in through existing APIs, apps or widgets with little change."],
    moderate: ["Moderate readiness", "Several AI features fit now; some need light groundwork first."],
    groundwork: ["Needs groundwork", "A few foundations (platform access, structured content) would make AI features easier to add."],
  } as const;

  return { version: READINESS_VERSION, score, band, bandLabel: BAND[band][0], bandSummary: BAND[band][1], components, signals: buildSignals(input) };
}

/** The four signal groups shown to visitors (plan §2): platform, chat/support widgets, search & forms, structured data & sitemaps. */
function buildSignals(input: ReadinessInput): SignalGroup[] {
  // Strongest findings first, so "confirmed" is never listed below a "possible" one.
  const rank: Record<string, number> = { confirmed: 0, inferred: 1, possible: 2 };
  const shown = input.technologies.filter((t) => t.certainty !== "unknown").sort((a, b) => (rank[a.certainty] ?? 3) - (rank[b.certainty] ?? 3));
  const techItems = (cats: string[]): SignalItem[] =>
    shown.filter((t) => cats.includes(t.category)).map((t) => ({ label: t.label, status: "found", certainty: t.certainty, refs: t.refs.slice(0, 3) }));
  const capItem = (key: string, label: string): SignalItem => {
    const c = input.capabilities.find((x) => x.key === key);
    return c ? { label, status: "found", certainty: c.certainty, refs: c.refs.slice(0, 3) } : { label, status: "not_found", refs: [] };
  };
  const platform = techItems(["ecommerce", "cms", "headless_cms", "framework"]);
  const chat = techItems(["live_chat", "ai_assistant"]);
  return [
    { key: "platform", label: "Platform & framework", items: platform.length ? platform : [{ label: "Platform not identified publicly", status: "not_found", refs: [] }] },
    { key: "chat_support", label: "Chat & support widgets", items: [...(chat.length ? chat : [{ label: "No chat or support widget", status: "not_found" as const, refs: [] }]), capItem("support_content", "Help / FAQ pages")] },
    {
      key: "search_forms",
      label: "Search & form flows",
      items: [capItem("site_search", "Site search"), capItem("lead_capture_forms", "Enquiry / contact forms"), capItem("online_checkout", "Checkout"), capItem("booking", "Booking / scheduling")].filter((i, idx) => idx < 2 || i.status === "found"),
    },
    {
      key: "structured_data",
      label: "Structured data & sitemaps",
      items: [capItem("structured_data", "Structured data (schema.org)"), { label: "XML sitemap", status: input.sitemap.found ? "found" : "not_found", detail: input.sitemap.found ? `${sitemapCount(input.sitemap)} URLs` : undefined, refs: input.sitemap.ref ? [input.sitemap.ref] : [] }],
    },
  ];
}
