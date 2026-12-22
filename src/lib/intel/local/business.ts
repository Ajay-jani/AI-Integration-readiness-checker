import type { BusinessProfile } from "../schemas";
import { Citer, type LocalInput, type LocalPage } from "./citer";
import { GENERIC_HEADINGS, INDUSTRIES, SEGMENTS, type Industry } from "./taxonomy";
import { countTerm, keyPhrases, listJoin, norm, passageAround, plural, stripBrand, titleCase } from "./text";

/** Facts the opportunity engine reuses (derived once, all traceable to evidence). */
export interface BusinessFacts {
  name: string;
  industry: Industry | null;
  industryConfidence: "clear" | "likely" | "unclear";
  model: BusinessProfile["businessModel"]["value"];
  offerings: string[];
  segments: string[];
  pagesByType: Record<string, number>;
  textChars: number;
  supportPages: number;
  productPages: number;
  contentPages: number;
  forms: { lead: number; booking: number; upload: number; search: number; newsletter: number; login: number; freeTextLead: boolean };
  caps: Set<string>;
  tech: { byCategory: Record<string, string[]>; platform: { name: string; integration: string | null; certainty: string } | null };
  keyTopics: string[];
  homeRef: string[];
}

const MODEL_LABEL: Record<string, string> = {
  b2b_services: "B2B services",
  b2c_ecommerce: "online retail (B2C eCommerce)",
  b2b_ecommerce: "B2B eCommerce",
  saas: "software as a service",
  marketplace: "marketplace",
  agency: "agency / professional services",
  local_services: "local services",
  hospitality: "hospitality",
  healthcare: "healthcare services",
  education: "education",
  nonprofit: "non-profit",
  media_publishing: "media & publishing",
  manufacturing: "manufacturing",
  financial_services: "financial services",
  real_estate: "real estate",
  other: "other",
};
export const modelLabel = (m: string) => MODEL_LABEL[m] ?? m.replace(/_/g, " ");

const JSONLD_INDUSTRY: Record<string, string> = {
  restaurant: "restaurant_food", cafeorcoffeeshop: "restaurant_food", bakery: "restaurant_food", foodestablishment: "restaurant_food",
  hotel: "hospitality_travel", lodgingbusiness: "hospitality_travel", resort: "hospitality_travel", travelagency: "hospitality_travel", touristattraction: "tours_activities", touristtrip: "tours_activities", touroperator: "tours_activities",
  medicalclinic: "healthcare", dentist: "healthcare", hospital: "healthcare", physician: "healthcare", medicalorganization: "healthcare",
  educationalorganization: "education", school: "education", collegeoruniversity: "education", course: "education",
  realestateagent: "real_estate", autodealer: "automotive", autorepair: "automotive", legalservice: "legal", attorney: "legal",
  financialservice: "financial_services", insuranceagency: "financial_services", accountingservice: "financial_services",
  store: "retail_ecommerce", clothingstore: "retail_ecommerce", onlinestore: "retail_ecommerce", product: "retail_ecommerce",
  softwareapplication: "saas", webapplication: "saas", ngo: "nonprofit", newsmediaorganization: "media_publishing",
  beautysalon: "beauty_wellness", healthandbeautybusiness: "beauty_wellness", sportsactivitylocation: "beauty_wellness",
  generalcontractor: "construction_home", homeandconstructionbusiness: "construction_home", plumber: "construction_home",
  employmentagency: "recruitment",
};

const PLATFORM_CATEGORIES = ["ecommerce", "cms", "headless_cms", "framework"];
const CTA = /^(book|start|get|request|view|see|try|join|buy|shop now|download|sign|apply|learn|read|discover|explore|contact|call|watch|subscribe|schedule|talk)\b/i;
/** Words that make a short label look like something the business sells. */
const OFFERING_WORDS = /\b(development|design|consulting|consultancy|automation|maintenance|marketing|optimi[sz]ation|seo|repair|installation|cleaning|treatment|therapy|insurance|loans?|courses?|training|audit|integration|hosting|support|services?|solutions?|management|accounting|rental|delivery|catering|coaching|photography|printing|manufacturing|engineering|recruitment|staffing|analytics|security|migration|strategy|branding|apps?|software|platform|cms|ecommerce|e-commerce|chatbots?|agents?)\b/i;

export function analyseBusiness(input: LocalInput, citer: Citer): { profile: BusinessProfile; facts: BusinessFacts } {
  const pages = input.pages.filter((p) => p.text || p.title);
  const home = pages.find((p) => p.pageType === "home") ?? pages[0];
  const metaOf = (p: LocalPage) => {
    const e = input.evidence.find((x) => x.pageId === p.id && x.location.endsWith("<title> / meta description"));
    // The excerpt is "title - description". Titles often hold " - " themselves, so cut off the known title, never split.
    const rest = e && p.title && e.excerpt.startsWith(p.title) ? e.excerpt.slice(p.title.length).replace(/^ [-\u2014] /, "").trim() : "";
    return { ref: e?.ref, meta: rest || null };
  };
  const homeMeta = home ? metaOf(home) : { ref: undefined, meta: null };
  const homeRef = homeMeta.ref ? [homeMeta.ref] : [];

  // ---------------- name ----------------
  const name = businessName(input, pages) ?? input.host.replace(/^www\./, "");

  // ---------------- industry ----------------
  const ind = scoreIndustries(input, pages, metaOf);
  const industry = ind.top;
  const industryLabel = industry ? (ind.also ? `${industry.label} / ${ind.also.label}` : industry.label) : "Unclear from public content";

  // ---------------- capabilities / tech ----------------
  // Capabilities inferred only from a link pattern are too weak to build recommendations on (booking especially).
  const caps = new Set(input.capabilities.filter((c) => c.certainty === "confirmed" || c.key !== "booking").map((c) => c.key));
  const byCategory: Record<string, string[]> = {};
  for (const t of input.technologies.filter((t) => t.certainty !== "possible")) (byCategory[t.category] ??= []).push(t.label);
  const platformF = input.technologies
    .filter((t) => PLATFORM_CATEGORIES.includes(t.category) && t.certainty !== "possible")
    .sort((a, b) => PLATFORM_CATEGORIES.indexOf(a.category) - PLATFORM_CATEGORIES.indexOf(b.category))[0];
  const platform = platformF ? { name: platformF.label, integration: platformF.integration ?? null, certainty: platformF.certainty } : null;

  const pagesByType: Record<string, number> = {};
  pages.forEach((p) => (pagesByType[p.pageType] = (pagesByType[p.pageType] ?? 0) + 1));
  // The same form in a site-wide footer or pop-up is one form, not one per page
  const allForms = [...new Map(pages.flatMap((p) => p.forms).map((f) => [JSON.stringify([f.purpose, f.fields.map((x) => [x.name, x.type])]), f])).values()];
  const forms = {
    lead: allForms.filter((f) => f.purpose.some((x) => x === "contact" || x === "quote")).length,
    booking: allForms.filter((f) => f.purpose.includes("booking")).length,
    upload: allForms.filter((f) => f.purpose.includes("file_upload")).length,
    search: allForms.filter((f) => f.purpose.includes("search")).length,
    newsletter: allForms.filter((f) => f.purpose.includes("newsletter")).length,
    login: allForms.filter((f) => f.purpose.includes("login")).length,
    freeTextLead: allForms.some((f) => f.purpose.some((x) => x === "contact" || x === "quote") && f.fields.some((fl) => fl.type === "textarea")),
  };

  // ---------------- business model ----------------
  const allNorm = norm(pages.map((p) => `${p.title ?? ""} ${p.headings.join(" ")} ${p.text}`).join(" "));
  const cueCount = (cues: string[]) => cues.reduce((s, c) => s + countTerm(allNorm, c), 0);
  const modelReasons: string[] = [];
  const modelCues: string[] = [];
  let model: BusinessFacts["model"] = industry?.model ?? "other";
  const ecomTech = (byCategory.ecommerce ?? [])[0];
  if (caps.has("online_checkout") || ecomTech) {
    const wholesale = cueCount(["wholesale", "bulk order", "trade account", "b2b pricing", "minimum order"]) >= 2;
    model = wholesale ? "b2b_ecommerce" : "b2c_ecommerce";
    modelReasons.push(ecomTech ? `runs on ${ecomTech}` : "has an online checkout");
    if (wholesale) modelReasons.push("mentions wholesale/trade ordering");
    modelCues.push("cart", "checkout", "shop", "add to cart");
  } else if (industry?.id === "saas" || (pagesByType.pricing && (caps.has("customer_accounts") || forms.login) && cueCount(INDUSTRIES.find((i) => i.id === "saas")!.strong) >= 1)) {
    model = "saas";
    modelReasons.push(pagesByType.pricing ? "sells subscription plans (pricing page) for its software" : "presents a software product used by customers' teams");
    modelCues.push("pricing", "free trial", "plans", "sign up");
  } else if (cueCount(["become a seller", "sell on", "list your property", "list your business", "for sellers", "become a vendor"]) >= 3) {
    model = "marketplace";
    modelReasons.push("invites sellers/vendors to list on the platform");
    modelCues.push("sellers", "vendors", "list your");
  } else if (industry && ["software_services", "marketing_creative"].includes(industry.id)) {
    model = "agency";
    modelReasons.push(`offers ${industry.label.toLowerCase()} delivered as client projects`);
    modelCues.push(...industry.strong.slice(0, 4));
  } else if (industry) {
    modelReasons.push(`reads like a typical ${industry.label.toLowerCase()} business`);
    modelCues.push(...industry.strong.slice(0, 4));
  }
  if (caps.has("lead_capture_forms") && !["b2c_ecommerce", "b2b_ecommerce"].includes(model)) modelReasons.push("wins customers through enquiry/quote forms");
  if (caps.has("booking")) modelReasons.push("takes bookings online");

  // ---------------- offerings ----------------
  const offerings = extractOfferings(pages, name, metaOf, citer, ["agency", "b2b_services", "local_services"].includes(model));

  // ---------------- key topics (TF-IDF style) ----------------
  const topics = keyPhrases(
    pages.map((p) => ({ id: p.id, fields: [{ text: p.title ?? "", weight: 4 }, { text: p.headings.join(". "), weight: 2 }, { text: p.text.slice(0, 12_000), weight: 1 }] })),
    20,
  )
    .map((k) => k.phrase)
    .filter((k) => !norm(name).includes(k) && k.split(" ").length >= 1);

  // ---------------- segments ----------------
  const headNorm = norm(pages.map((p) => `${p.title ?? ""} ${p.headings.join(" ")} ${metaOf(p).meta ?? ""}`).join(" "));
  const segments = SEGMENTS.map((s) => {
    const body = s.cues.reduce((n, c) => n + countTerm(allNorm, c), 0);
    const head = s.cues.reduce((n, c) => n + countTerm(headNorm, c), 0);
    const cue = s.cues.find((c) => countTerm(allNorm, c) > 0);
    return { ...s, score: body + head * 3, cue };
  })
    // Businesses that sell to businesses: consumer-type cues usually describe THEIR clients' customers.
    .filter((s) => s.score >= 3 && s.cue && !(["agency", "b2b_services", "manufacturing"].includes(model) && /Consumers|Patients|Students|Homeowners|Travellers/.test(s.label)))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
  // Industries a B2B business says it serves (e.g. headings "Real Estate", "Automotive").
  const servedIndustries = INDUSTRIES.filter((i) => i.id !== industry?.id && pages.some((p) => ["home", "services", "about"].includes(p.pageType) && p.headings.some((h) => norm(h) === norm(i.label) || norm(h) === norm(i.label.split(" & ")[0]) || i.strong.some((c) => norm(h) === c))));

  // ---------------- journeys (from observed capabilities) ----------------
  const capRefs = (k: string) => input.capabilities.find((c) => c.key === k)?.refs.slice(0, 3) ?? [];
  const journeys: BusinessProfile["userJourneys"] = [];
  if (caps.has("online_checkout") || caps.has("product_catalog"))
    journeys.push({ name: "Online purchase", steps: ["Browse product/collection pages", "Open a product page", ...(caps.has("online_checkout") ? ["Add to cart", "Check out and pay online"] : ["Contact or visit to buy (no online checkout observed)"])], evidence: [...capRefs("online_checkout"), ...capRefs("product_catalog")].slice(0, 4) });
  if (caps.has("lead_capture_forms"))
    journeys.push({ name: "Enquiry to sale", steps: ["Read service/product pages", `Submit an enquiry or quote form (${plural(forms.lead, "form")} observed)`, "Team responds and qualifies the lead"], evidence: capRefs("lead_capture_forms") });
  if (caps.has("booking")) journeys.push({ name: "Booking", steps: ["Choose a service/date", "Book online or via a booking link", "Receive confirmation"], evidence: capRefs("booking") });
  if (caps.has("customer_accounts")) journeys.push({ name: "Customer account", steps: ["Sign up or log in", "Manage orders, bookings or settings"], evidence: capRefs("customer_accounts") });
  if (caps.has("support_content") || caps.has("developer_docs"))
    journeys.push({ name: "Self-service help", steps: ["Open FAQ / help / documentation pages", "Find an answer or contact support"], evidence: [...capRefs("support_content"), ...capRefs("developer_docs")].slice(0, 3) });
  if (caps.has("email_capture")) journeys.push({ name: "Newsletter sign-up", steps: ["Enter email in a newsletter form", "Receive marketing emails"], evidence: capRefs("email_capture") });

  // ---------------- operational signals ----------------
  const ops: BusinessProfile["operationalSignals"] = [];
  const techRefs = (cat: string) => input.technologies.filter((t) => t.category === cat && t.certainty !== "possible").flatMap((t) => t.refs).slice(0, 3);
  if (caps.has("lead_capture_forms"))
    ops.push({ type: "lead_handling", observation: `${plural(forms.lead, "enquiry/quote form")} ${forms.lead === 1 ? "collects" : "collect"} leads${forms.freeTextLead ? " with free-text messages that someone has to read and route" : ""}${byCategory.crm ? `; ${byCategory.crm.join(", ")} detected for lead management` : "; no CRM was detected publicly"}.`, evidence: [...capRefs("lead_capture_forms"), ...techRefs("crm")].slice(0, 4) });
  if (byCategory.live_chat) ops.push({ type: "customer_support", observation: `Live chat/support tool installed: ${byCategory.live_chat.join(", ")} - customer questions are answered in real time today.`, evidence: techRefs("live_chat") });
  if (caps.has("support_content")) ops.push({ type: "knowledge_sharing", observation: `Help/FAQ content published (${plural(pagesByType.support ?? 1, "support page")} analysed) - a ready knowledge source.`, evidence: capRefs("support_content") });
  if (caps.has("product_catalog")) ops.push({ type: "catalog_management", observation: `Product catalogue pages present (${plural((pagesByType.products ?? 0) + (pagesByType.product_detail ?? 0), "catalogue page")} sampled) - product data is created and maintained.`, evidence: capRefs("product_catalog") });
  if (caps.has("online_checkout")) ops.push({ type: "order_operations", observation: "Orders are taken online, which implies order, payment and fulfilment handling behind the scenes.", evidence: capRefs("online_checkout") });
  if (caps.has("booking")) ops.push({ type: "scheduling", observation: "Appointments/bookings are taken online - scheduling and reminders are part of daily operations.", evidence: capRefs("booking") });
  if (caps.has("document_intake")) ops.push({ type: "document_handling", observation: `${plural(forms.upload, "form")} ${forms.upload === 1 ? "accepts" : "accept"} file uploads - documents arrive and must be reviewed.`, evidence: capRefs("document_intake") });
  if (caps.has("content_library")) ops.push({ type: "content_production", observation: `Publishes blog/resources/case studies (${plural((pagesByType.blog_post ?? 0) + (pagesByType.blog_index ?? 0) + (pagesByType.case_studies ?? 0), "content page")} sampled).`, evidence: capRefs("content_library") });
  if (byCategory.analytics) ops.push({ type: "data_reporting", observation: `Web analytics installed (${byCategory.analytics.join(", ")}) - traffic and conversion data already exists.`, evidence: techRefs("analytics") });

  // ---------------- information gaps ----------------
  const gaps: BusinessProfile["informationGaps"] = [];
  if (caps.has("lead_capture_forms")) gaps.push({ question: "Roughly how many enquiries arrive per month, and who handles them today?", whyItMatters: "Volume decides whether lead triage automation pays back." });
  if (!byCategory.crm) gaps.push({ question: "Where are customer and lead records kept (CRM, spreadsheet, email)?", whyItMatters: "Most automations need to read or write this system." });
  if (caps.has("online_checkout") || caps.has("product_catalog")) gaps.push({ question: "How many products/SKUs are active and how often does the catalogue change?", whyItMatters: "Sizes content generation and recommendation opportunities." });
  if (caps.has("support_content") || byCategory.live_chat) gaps.push({ question: "What are the most common customer questions, and how many support conversations happen per week?", whyItMatters: "Defines the scope and value of an assistant or support automation." });
  gaps.push({ question: "Do we have admin/API access to the website platform and the systems behind it?", whyItMatters: "Integration effort depends on available APIs and permissions." });
  if (industry && ["healthcare", "financial_services", "legal"].includes(industry.id)) gaps.push({ question: "Which regulations apply to customer data (e.g. health or financial privacy rules)?", whyItMatters: "Determines what data an AI service may process and where." });

  // ---------------- sufficiency ----------------
  const textChars = pages.reduce((s, p) => s + p.text.length, 0);
  const sufficiency: BusinessProfile["sufficiency"] =
    textChars >= 3000 && pages.length >= 3 && (offerings.length >= 2 || ind.confidence !== "unclear") ? "sufficient" : textChars >= 800 ? "partial" : "insufficient";

  // ---------------- summary ----------------
  const selfDescription = homeMeta.meta ?? home?.headings[0] ?? null;
  // Keep the self-description short and end it on a word boundary so the summary never cuts mid-word.
  const shortSelf = selfDescription && selfDescription.length > 160 ? `${selfDescription.slice(0, 160).replace(/\s+\S*$/, "")}…` : selfDescription;
  const sentence2 = industry
    ? `It is ${ind.confidence === "clear" ? "" : "most likely "}${article(industry.label)} ${industry.label.toLowerCase()}${ind.also ? ` and ${ind.also.label.toLowerCase()}` : ""} business${industry.label.toLowerCase().includes(modelLabel(model).toLowerCase()) ? "" : ` (${modelLabel(model)})`}${offerings.length ? ` offering ${listJoin(offerings.slice(0, 3).map((o) => o.name), 3)}` : ""}.`
    : "The industry could not be determined confidently from public content.";
  const sentence1 = shortSelf ? `${name} describes itself as “${shortSelf.replace(/[.\s]+$/, "")}”.` : `${name}'s homepage gives no short self-description.`;
  // Drop the self-description first if the summary would exceed the schema's 400-character limit.
  const summaryText = `${sentence1} ${sentence2}`.length <= 400 ? `${sentence1} ${sentence2}` : sentence2.slice(0, 400);

  const profile: BusinessProfile = {
    businessName: name,
    summary: { text: summaryText, evidence: [...homeRef, ...offerings.flatMap((o) => o.evidence).slice(0, 2), ...ind.refs.slice(0, 1)].slice(0, 6) },
    industry: { value: industryLabel, evidence: ind.refs },
    businessModel: { value: model, explanation: modelReasons.length ? `The site ${listJoin(modelReasons, 4)}.` : "No strong signal for a specific business model.", evidence: citer.find(modelCues, { max: 3 }).concat(caps.has("online_checkout") ? capRefs("online_checkout").slice(0, 1) : []).slice(0, 4) },
    offerings: offerings.slice(0, 8),
    customerSegments: [
      ...(["agency", "b2b_services", "saas"].includes(model) && servedIndustries.length >= 2
        ? [{ text: `Businesses in ${listJoin(servedIndustries.map((i) => i.label.toLowerCase()), 5)} (industries the site says it serves).`, evidence: citer.cite(servedIndustries.map((i) => i.label.split(" & ")[0]), { max: 3 }) }]
        : []),
      ...segments.map((s) => ({ text: `${s.label} - the site refers to “${s.cue}”.`, evidence: citer.cite([s.cue!], { max: 2 }) })),
    ]
      .filter((s) => s.evidence.length)
      .slice(0, 5),
    userJourneys: journeys.filter((j) => j.evidence.length),
    operationalSignals: ops.filter((o) => o.evidence.length),
    informationGaps: gaps.slice(0, 8),
    sufficiency,
  };

  const facts: BusinessFacts = {
    name,
    industry,
    industryConfidence: ind.confidence,
    model,
    offerings: offerings.map((o) => o.name),
    segments: segments.map((s) => s.label),
    pagesByType,
    textChars,
    supportPages: (pagesByType.support ?? 0) + (pagesByType.docs ?? 0),
    productPages: (pagesByType.products ?? 0) + (pagesByType.product_detail ?? 0),
    contentPages: (pagesByType.blog_post ?? 0) + (pagesByType.blog_index ?? 0) + (pagesByType.case_studies ?? 0),
    forms,
    caps,
    tech: { byCategory, platform },
    keyTopics: topics,
    homeRef,
  };
  return { profile, facts };
}

const article = (w: string) => (/^[aeiou]/i.test(w) ? "an" : "a");

function businessName(input: LocalInput, pages: LocalPage[]): string | null {
  for (const p of pages) {
    for (const j of p.jsonLd) {
      if (!j.types.some((t) => /organization|localbusiness|corporation|store|restaurant|hotel/i.test(t))) continue;
      const m = /(?:^|\| )name: ([^|]{2,80})/.exec(j.summary);
      if (m) return m[1].trim();
    }
  }
  // Most common title segment across pages = the brand.
  const counts = new Map<string, number>();
  for (const p of pages) {
    const segs = (p.title ?? "").split(/\s+[|–\u2014\-:·•]\s+/).map((s) => s.trim()).filter((s) => s.length > 1 && s.length < 60);
    new Set(segs).forEach((s) => counts.set(s, (counts.get(s) ?? 0) + 1));
  }
  const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  if (best && best[1] >= Math.max(2, Math.ceil(pages.length * 0.4))) return best[0];
  const home = pages.find((p) => p.pageType === "home");
  const seg = home?.title?.split(/\s+[|–\u2014\-:·•]\s+/).map((s) => s.trim());
  return seg && seg.length > 1 ? seg[seg.length - 1] : null;
}

const MIN_LEAD = 1.25;

function scoreIndustries(input: LocalInput, pages: LocalPage[], metaOf: (p: LocalPage) => { meta: string | null; ref?: string }) {
  const scores = new Map<string, number>();
  const docHits = new Map<string, Set<string>>();
  for (const p of pages) {
    const isHome = p.pageType === "home";
    const fields = [
      { t: norm(p.title ?? ""), w: isHome ? 6 : 3 },
      { t: norm(metaOf(p).meta ?? ""), w: isHome ? 5 : 2 },
      { t: norm(p.headings.slice(0, 3).join(" . ")), w: isHome ? 4 : 2 },
      { t: norm(p.headings.slice(3).join(" . ")), w: 1 },
      { t: norm(isHome ? p.navLabels.join(" . ") : ""), w: 2 },
      { t: norm(p.text.slice(0, 15_000)), w: 0.5 },
    ];
    // Pages that list industries a company SERVES say little about its own industry.
    const servesPage = /\/(industr|sector|who-we-serve|clients)/i.test(p.url) ? 0.25 : 1;
    for (const ind of INDUSTRIES) {
      let s = 0;
      for (const f of fields) {
        if (!f.t) continue;
        for (const c of ind.strong) s += Math.min(countTerm(f.t, c), 3) * 3 * f.w;
        for (const c of ind.weak) s += Math.min(countTerm(f.t, c), 3) * 0.6 * f.w;
      }
      s *= servesPage;
      if (s > 0) {
        scores.set(ind.id, (scores.get(ind.id) ?? 0) + s);
        if (!docHits.has(ind.id)) docHits.set(ind.id, new Set());
        docHits.get(ind.id)!.add(p.id);
      }
    }
    for (const j of p.jsonLd) for (const t of j.types) {
      const id = JSONLD_INDUSTRY[t.toLowerCase()];
      if (id) scores.set(id, (scores.get(id) ?? 0) + 25);
    }
  }
  // Spread bonus: an industry evidenced on many pages is more credible than one heavy page.
  const ranked = [...scores.entries()].map(([id, s]) => ({ id, s: s * (1 + Math.log(1 + (docHits.get(id)?.size ?? 0)) / 2) })).sort((a, b) => b.s - a.s);
  const [first, second] = ranked;
  const ratio = first && second ? first.s / second.s : 99;
  const top = first && first.s >= 12 ? INDUSTRIES.find((i) => i.id === first.id)! : null;
  const confidence: BusinessFacts["industryConfidence"] = !top ? "unclear" : ratio >= 1.8 && first.s >= 40 ? "clear" : "likely";
  // A hotel with famous restaurants, a charity that sells tours: when two fit about equally, name both instead of picking one.
  const also = top && second && ratio < MIN_LEAD ? INDUSTRIES.find((i) => i.id === second.id)! : null;
  // Evidence: the strongest cues for the chosen industry.
  const citer = new Citer(input);
  const refs = top ? citer.find(top.strong, { max: 3 }).concat(citer.find(top.weak, { max: 1 })).slice(0, 4) : [];
  return { top, also, confidence, refs, ranked };
}

function extractOfferings(pages: LocalPage[], brand: string, metaOf: (p: LocalPage) => { meta: string | null; ref?: string }, citer: Citer, serviceModel: boolean) {
  const cands = new Map<string, { name: string; score: number; pages: Set<LocalPage> }>();
  const add = (raw: string, score: number, p: LocalPage, strong = false) => {
    const name = raw.replace(/\s+/g, " ").replace(/[.:!?]+$/, "").trim();
    const words = name.split(" ");
    if (name.length < 3 || name.length > 60 || words.length > 7) return;
    if (/^(from|the|a|an|to|for|with|and|or|easy|simple|more|all|get|make|turn|built|powered)\b/i.test(name)) return; // slogans
    if (/\b(added to|cart|bag|wishlist|follow|subscribe|newsletter|sign up|log ?in|opens in a new tab|policy|select an?|choose an?|size guide|filter|sort by)\b/i.test(name)) return; // UI text
    if (/\b(terms|conditions|privacy|cookies?|copyright|all rights|disclaimer|accessibility|partner of|partners?hip with|proud (partner|member|sponsor)|sitemap|careers?|press|donate|donations?|membership|become a|examples?)\b/i.test(name)) return; // footer & legal links
    if (!strong && words.length === 1) return; // lone words ("Company", "Support", "Prep") are rarely offerings
    // Service businesses: headings like "Health and Wellness" are usually client sectors or portfolio tags, not services.
    if (!strong && serviceModel && !OFFERING_WORDS.test(name)) return;
    if (GENERIC_HEADINGS.test(name)) return;
    if (/\b(we|our|you|your|us|i|my)\b/i.test(name) && words.length > 2) return; // slogans, not offerings
    if (/[?→»›]/.test(raw) || /^(how|why|what|when|where|who)\b/i.test(name)) return;
    if (/^([Ss]upport|[Hh]elp) ([Tt]he |[Oo]ur )?[A-Z]/.test(name) && !/^support (services?|plans?|packages?)/i.test(name)) return; // "Support Everglades Institute" asks for a gift
    if (CTA.test(name)) return; // calls to action ("Book a free review", "View all services")
    if (norm(brand) && norm(name) === norm(brand)) return;
    const key = norm(name).replace(/s\b/g, "");
    // Keep the site's own casing (e.g. "eCommerce"); only title-case all-lowercase labels.
    const cur = cands.get(key) ?? { name: name === name.toLowerCase() ? titleCase(name) : name, score: 0, pages: new Set() };
    cur.score += score;
    cur.pages.add(p);
    cands.set(key, cur);
  };
  for (const p of pages) {
    const isOffering = ["services", "products", "product_detail", "pricing"].includes(p.pageType);
    if (isOffering && p.title) add(stripBrand(p.title, brand), 5, p, true);
    if (isOffering && p.headings[0]) add(p.headings[0], 3, p, true);
    if (["home", "services", "products"].includes(p.pageType)) p.headings.slice(1, 30).forEach((h) => add(h, 1.5, p));
    if (p.pageType === "home") p.navLabels.slice(0, 60).forEach((n) => add(n, OFFERING_WORDS.test(n) ? 3 : 1, p));
    for (const j of p.jsonLd) if (j.types.some((t) => /^(product|service|offer|course|menuitem)$/i.test(t))) {
      const m = /(?:^|\| )name: ([^|]{2,80})/.exec(j.summary);
      if (m) add(m[1], 5, p, true);
    }
  }
  return [...cands.values()]
    .map((c) => ({ ...c, score: c.score + (c.pages.size - 1) * 1.5 }))
    .filter((c) => c.score >= 3)
    .sort((a, b) => b.score - a.score)
    .slice(0, 10)
    .map((c) => {
      const page = [...c.pages].find((p) => ["services", "products", "product_detail"].includes(p.pageType)) ?? [...c.pages][0];
      const meta = metaOf(page);
      const desc = (meta.meta && ["services", "products", "product_detail"].includes(page.pageType) ? meta.meta : passageAround(page.text, [c.name], 140)) ?? `Featured on ${new URL(page.url).pathname}.`;
      const refs = citer.find([c.name], { max: 2 });
      return { name: c.name, description: desc.slice(0, 300), evidence: (refs.length ? refs : meta.ref ? [meta.ref] : citer.cite([c.name], { max: 1 })).slice(0, 3) };
    })
    .filter((o) => o.evidence.length)
    .slice(0, 8);
}
