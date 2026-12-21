import { CATALOGUE } from "../catalogue";
import { objectiveMatches } from "../objectives";
import type { OpportunitiesOutput, OpportunityDraft } from "../schemas";
import type { BusinessFacts } from "./business";
import type { Citer, LocalInput } from "./citer";
import { listJoin, plural } from "./text";

/**
 * Rule-based opportunity engine (no AI API). Each catalogue category has a rule that looks at verified facts
 * (capabilities, technologies, industry, page inventory) and either proposes a specific, evidence-cited opportunity
 * with explained ratings, or rejects the category with a reason. Final scores/feasibility still come from rubric.ts.
 */

type Rating = "low" | "medium" | "high";
type Effort = "small" | "medium" | "large";
interface Candidate {
  fit: number; // 0–10, ≥5 to be proposed
  /** connection defaults to the catalogue's defaultConnection when a rule does not set it */
  draft: Omit<OpportunityDraft, "categoryId" | "connection"> & { connection?: OpportunityDraft["connection"] };
}
interface Ctx {
  f: BusinessFacts;
  input: LocalInput;
  citer: Citer;
  capRefs: (k: string) => string[];
  techRefs: (cat: string) => string[];
  surface: string; // where things plug into the existing site
  platformName: string | null;
}
type Rule = (c: Ctx) => Candidate | { reject: string };

const r = <T extends string>(rating: T, reason: string) => ({ rating, reason: reason.slice(0, 300) });
const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))];

// Industry-flavoured wording for the assistant (the most common first opportunity).
const ASSISTANT_TITLE: Record<string, string> = {
  healthcare: "Patient FAQ & appointment assistant (no medical advice)",
  restaurant_food: "Menu, opening hours & reservation assistant",
  hospitality_travel: "Guest enquiry & booking assistant",
  real_estate: "Property enquiry assistant that qualifies buyers and tenants",
  retail_ecommerce: "Shopping assistant for product, size & delivery questions",
  automotive: "Vehicle enquiry & test-drive booking assistant",
  education: "Admissions & course enquiry assistant",
  software_services: "Pre-sales assistant that answers service questions and books discovery calls",
  marketing_creative: "Pre-sales assistant that answers service questions and books discovery calls",
  saas: "Product & documentation assistant",
  financial_services: "Product FAQ assistant with compliant hand-off to advisers",
  legal: "Practice-area FAQ & consultation-request assistant (no legal advice)",
  manufacturing: "Product specification & quote-request assistant",
};

const RULES: Record<string, Rule> = {
  assistant: (c) => {
    const { f } = c;
    if (f.textChars < 1500) return { reject: "Too little written content on the site for an assistant to answer from reliably." };
    const hasAi = f.tech.byCategory.ai_assistant?.length;
    let fit = 3 + (f.caps.has("support_content") ? 3 : 0) + (f.tech.byCategory.live_chat ? 2 : 0) + (f.forms.lead ? 2 : 0) + (f.textChars >= 8000 ? 1 : 0) + (f.offerings.length >= 4 ? 1 : 0);
    if (hasAi) fit -= 3;
    const ev = uniq([...c.capRefs("support_content"), ...c.techRefs("live_chat"), ...c.capRefs("lead_capture_forms"), ...f.homeRef]).slice(0, 6);
    const value: Rating = (f.forms.lead || f.tech.byCategory.live_chat) && f.offerings.length >= 2 ? "high" : "medium";
    const data: Rating = f.caps.has("support_content") && f.textChars >= 8000 ? "high" : f.textChars >= 3000 ? "medium" : "low";
    return {
      fit,
      draft: {
        title: hasAi
          ? `Upgrade the existing assistant (${f.tech.byCategory.ai_assistant!.join(", ")}) to answer from ${f.name}'s own content`
          : (f.industry?.id === "retail_ecommerce" ? shoppingAssistantTitle(c.input) : f.industry && ASSISTANT_TITLE[f.industry.id]) ?? "AI assistant that answers visitor questions from the site's own content",
        businessProblem: `Visitors have questions about ${f.offerings.length ? listJoin(f.offerings.map((o) => o.toLowerCase()), 3) : "the offering"} before they buy or enquire. Today they must search pages${f.forms.lead ? ", fill in a form and wait for a reply" : ""}${f.tech.byCategory.live_chat ? ` or wait for someone on ${f.tech.byCategory.live_chat[0]}` : ""}.`,
        currentProcess: f.tech.byCategory.live_chat ? `Questions go to ${f.tech.byCategory.live_chat.join(", ")} and are answered by staff.` : f.forms.lead ? `Questions arrive through ${plural(f.forms.lead, "enquiry form")} and are answered manually.` : "Visitors read pages on their own; no live help was observed.",
        proposedCapability: "A website assistant grounded only in the business's published pages, FAQs and policies, citing the page it used, with a hand-off to a person (or the enquiry form) when unsure.",
        howItWorks: `Pages are indexed into a search index (re-synced when content changes). Each question retrieves the most relevant passages and the assistant answers only from them, showing links. Unanswerable questions become a pre-filled enquiry${f.tech.byCategory.crm ? ` in ${f.tech.byCategory.crm[0]}` : ""}.`,
        integrationPoint: f.tech.byCategory.live_chat ? `Inside the existing ${f.tech.byCategory.live_chat[0]} widget (bot hand-off), or as a separate widget on ${c.surface}.` : `Chat widget added to ${c.surface}.`,
        requiredData: uniq(["Published pages, FAQs and policies (already public)", f.caps.has("product_catalog") ? "Product catalogue data" : "", "Answers to the top 20–50 real customer questions"]),
        requiredIntegrations: uniq([c.platformName ? `${c.platformName} content export or API` : "Sitemap/page crawl", f.tech.byCategory.crm ? `${f.tech.byCategory.crm[0]} (to create leads)` : "Email/notification for hand-off"]),
        dependencies: ["Someone to approve answers for sensitive topics (pricing, policies)", "Agreed escalation path to a person"],
        expectedBenefit: "Instant answers at any hour, fewer repetitive questions for staff, and more visitors converted into qualified enquiries.",
        securityPrivacy: "Answers only from public content; chat transcripts may contain personal data, so set retention limits and show a privacy notice.",
        limitations: "Quality depends on the published content being accurate and current; it must not give professional advice beyond published information.",
        evidence: ev,
        assessment: {
          businessValue: r(value, value === "high" ? "Visitors already ask questions through forms/chat; instant answers shorten the path to an enquiry." : "Useful for visitors, but no strong signal of high question volume."),
          dataReadiness: r(data, `${Math.round(f.textChars / 1000)}k characters of public content analysed${f.caps.has("support_content") ? " including FAQ/help pages" : ""}.`),
          integrationComplexity: r(c.platformName || f.tech.byCategory.live_chat ? "low" : "medium", c.platformName ? `${c.platformName} supports adding a widget without changing the core site.` : "Platform unconfirmed; a script tag usually still works."),
          implementationEffort: r("medium" as Effort, "Indexing, answer quality testing and hand-off flow — typically a few weeks."),
          operationalRisk: r("medium", "Customer-facing answers need guardrails and monitoring for wrong answers."),
          privacySensitivity: r(f.forms.lead ? "medium" : "low", f.forms.lead ? "Conversations can include contact details." : "Mostly public information."),
          runningCost: r("low", "Usage-based model and hosting costs; low at typical small-business traffic."),
        },
        openQuestions: ["What are the top questions customers ask today?", "Who should receive hand-offs, and in what hours?"],
      },
    };
  },

  workflow_automation: (c) => {
    const { f } = c;
    if (!f.forms.lead && !f.caps.has("booking")) return { reject: "No enquiry, quote or booking forms were observed, so there is no visible intake workflow to automate." };
    // Stores win customers through checkout, not enquiries: triage matters less there than for service businesses.
    const ecommerce = f.model === "b2c_ecommerce" || f.model === "b2b_ecommerce";
    const fit = (ecommerce ? 2 : 4) + (f.forms.lead ? 2 : 0) + (f.forms.freeTextLead ? 2 : 0) + (f.tech.byCategory.crm ? 1 : 0) + (f.forms.lead >= 2 && !ecommerce ? 1 : 0);
    return {
      fit,
      draft: {
        title: "Automatic enquiry triage, routing and first-reply drafting",
        businessProblem: `Every enquiry from ${plural(f.forms.lead || 1, "form")} has to be read, classified (sales, support, spam, urgency) and answered by hand, so response times depend on who is available.`,
        currentProcess: `Form submissions${f.forms.freeTextLead ? " include free-text messages that" : " that"} are handled manually${f.tech.byCategory.crm ? ` and recorded in ${f.tech.byCategory.crm.join(", ")}` : "; no CRM was detected publicly"}.`,
        proposedCapability: "Each new submission is classified (topic, intent, urgency, likely value), spam is filtered, key details are extracted, and a first reply is drafted for a person to approve and send.",
        howItWorks: `The form sends each submission to a small automation service (webhook). AI classifies and extracts fields, then the lead is routed to the right person${f.tech.byCategory.crm ? ` and created in ${f.tech.byCategory.crm[0]}` : " by email or into a shared sheet/CRM"} with a suggested reply.`,
        integrationPoint: `The existing enquiry forms on ${c.surface} (form webhook or email forwarding) — the visible form does not change.`,
        requiredData: ["Form submissions (already collected)", "Routing rules: who handles which type of enquiry", "A few example good replies"],
        requiredIntegrations: uniq(["Form plugin/service webhook", f.tech.byCategory.crm ? `${f.tech.byCategory.crm[0]} API` : "Email or CRM to receive routed leads"]),
        dependencies: ["Access to form settings to add a webhook", "Agreed categories and routing rules"],
        expectedBenefit: "Faster first response, no lost or misrouted enquiries, and less time spent on spam and admin.",
        securityPrivacy: "Processes personal contact data: use a provider with a data-processing agreement, minimise stored fields, keep humans approving outgoing replies.",
        limitations: "Classification needs a short tuning period on real submissions; unusual requests still need a person.",
        evidence: uniq([...c.capRefs("lead_capture_forms"), ...c.capRefs("booking"), ...c.techRefs("crm")]).slice(0, 6),
        assessment: {
          businessValue: r(f.forms.lead >= 2 || f.forms.freeTextLead ? "high" : "medium", "Enquiries are the main revenue entry point visible on the site."),
          dataReadiness: r("high", "The input is the form submission itself — no historical data is needed to start."),
          integrationComplexity: r("low", "Webhooks/email forwarding work with almost every form tool without touching the site code."),
          implementationEffort: r("small" as Effort, "One workflow, a classifier prompt and routing rules."),
          operationalRisk: r("low", "A person approves replies; misclassification only changes routing."),
          privacySensitivity: r("medium", "Names, emails and messages are processed."),
          runningCost: r("low", "Cost per enquiry is a fraction of a cent to a few cents."),
        },
        openQuestions: ["How many enquiries per month, and what share is spam?", "Which categories and owners should leads be routed to?"],
      },
    };
  },

  support_automation: (c) => {
    const { f } = c;
    const helpdesk = f.tech.byCategory.live_chat;
    const triggers = (helpdesk ? 3 : 0) + (f.caps.has("support_content") ? 2 : 0) + (f.caps.has("customer_accounts") ? 2 : 0) + (f.caps.has("online_checkout") ? 2 : 0);
    if (triggers < 2) return { reject: "No support desk, help centre, customer accounts or online orders were observed, so support volume is likely low or not visible." };
    return {
      fit: 3 + triggers,
      draft: {
        title: helpdesk ? `Support reply drafting and ticket triage inside ${helpdesk[0]}` : f.caps.has("online_checkout") ? "Product & order support chatbot with hand-off to your team" : "Support inbox triage and reply drafting",
        connection: helpdesk ? "api" : f.caps.has("online_checkout") ? "embed" : "webhook",
        businessProblem: `Customers ${f.caps.has("online_checkout") ? "ask about orders, delivery and returns" : "ask repeat questions"}; staff answer the same things again and again${helpdesk ? ` in ${helpdesk[0]}` : " by email"}.`,
        currentProcess: helpdesk ? `Support runs through ${helpdesk.join(", ")}.` : "Support appears to run through email/contact forms (no help-desk tool detected).",
        proposedCapability: "Incoming conversations are tagged by topic and urgency, and a draft answer is prepared from the help content and past replies for an agent to send.",
        howItWorks: "A help-desk integration reads each new conversation, searches approved help content, drafts a reply with sources, and suggests tags; agents edit and send. Common answers improve over time from agent edits.",
        integrationPoint: helpdesk ? `${helpdesk[0]} app/API — agents keep using the same tool.` : "The support email inbox (forwarding rule) or the contact form webhook.",
        requiredData: ["Help/FAQ content", "Past support conversations (internal, for tuning)", f.caps.has("online_checkout") ? "Order status data (read-only)" : ""].filter(Boolean),
        requiredIntegrations: uniq([helpdesk ? `${helpdesk[0]} API` : "Email inbox", f.caps.has("online_checkout") && c.platformName ? `${c.platformName} orders API (read-only)` : ""]),
        dependencies: ["Export of recent support conversations", "Agreement on tone and escalation rules"],
        expectedBenefit: "Shorter handling time per conversation and consistent answers, without replacing the support team.",
        securityPrivacy: "Conversations contain personal and order data: restrict access, avoid sending payment data, log what the AI sees.",
        limitations: "Needs past conversations to reach good quality; agents stay in the loop.",
        evidence: uniq([...c.techRefs("live_chat"), ...c.capRefs("support_content"), ...c.capRefs("customer_accounts"), ...c.capRefs("online_checkout")]).slice(0, 6),
        assessment: {
          businessValue: r(helpdesk || f.caps.has("online_checkout") ? "high" : "medium", helpdesk ? "A support tool is in place, so there is ongoing support volume." : "Support demand is implied but volume is unknown."),
          dataReadiness: r(f.caps.has("support_content") ? "medium" : "low", "Help content is public; past conversations are internal and not yet confirmed."),
          integrationComplexity: r(helpdesk ? "low" : "medium", helpdesk ? `${helpdesk[0]} has a documented app/API.` : "Depends on the email/help-desk setup."),
          implementationEffort: r("medium" as Effort, "Integration plus tuning on real conversations."),
          operationalRisk: r("low", "Agents approve every reply."),
          privacySensitivity: r("high", "Customer conversations may include personal and order details."),
          runningCost: r("low", "Scales with conversation volume."),
        },
        openQuestions: ["How many support conversations per week, and through which channels?", "Can we access an export of recent conversations?"],
      },
    };
  },

  generative_content: (c) => {
    const { f } = c;
    const catalogue = f.caps.has("product_catalog") || f.productPages >= 3;
    const content = f.caps.has("content_library") || f.contentPages >= 3;
    if (!catalogue && !content) return { reject: "No sizeable product catalogue or regularly published content was observed, so content generation would have little to work on." };
    const fit = 4 + (catalogue ? 3 : 0) + (content ? 2 : 0) + (f.model.includes("ecommerce") ? 1 : 0);
    return {
      fit,
      draft: {
        title: catalogue ? "Catalogue & schema enrichment: product copy, attributes and structured data (human-reviewed)" : "Draft blog posts and case studies from internal notes",
        businessProblem: catalogue ? "Writing and updating product titles, descriptions, attributes and SEO text for many items is slow and inconsistent." : `Publishing ${f.contentPages >= 3 ? "regular articles/case studies" : "content"} takes senior time to write and edit.`,
        currentProcess: catalogue ? `Catalogue pages are maintained manually${c.platformName ? ` in ${c.platformName}` : ""}.` : "Content is written and published manually.",
        proposedCapability: catalogue ? "Generate first drafts of descriptions, bullet points, attributes and meta text from supplier data or existing fields, in the brand's tone, queued for approval." : "Turn bullet notes, interviews or project data into on-brand first drafts, with suggested titles and meta descriptions.",
        howItWorks: `A small admin tool reads items/notes, generates drafts with a brand-style guide, and saves them as drafts${c.platformName ? ` in ${c.platformName}` : ""} for an editor to approve — nothing publishes automatically.`,
        integrationPoint: c.platformName ? `${c.platformName} admin/API (${catalogue ? "product" : "post"} drafts).` : "The CMS admin or a CSV import.",
        requiredData: catalogue ? ["Product data (names, specs, supplier text)", "Brand tone guide", "Examples of best-performing descriptions"] : ["Notes or project facts", "Brand tone guide", "Examples of good posts"],
        requiredIntegrations: [c.platformName ? `${c.platformName} API` : "CMS import/export"],
        dependencies: ["An editor to approve drafts", "Agreed tone and claims policy (no unverified claims)"],
        expectedBenefit: "Faster publishing, consistent quality and better search visibility for more pages.",
        securityPrivacy: "Uses product/marketing data only; low privacy exposure. Avoid generating unverifiable claims.",
        limitations: "Drafts need factual review; generic output if source data is thin.",
        evidence: uniq([...c.capRefs("product_catalog"), ...c.capRefs("content_library"), ...c.techRefs("ecommerce"), ...c.techRefs("cms")]).slice(0, 6),
        assessment: {
          businessValue: r(catalogue && f.model.includes("ecommerce") ? "high" : "medium", catalogue ? "Product pages drive sales and search traffic." : "Content supports marketing and SEO."),
          dataReadiness: r(catalogue ? "medium" : "medium", catalogue ? "Product pages exist; source specs/supplier data to be confirmed." : "Needs internal notes as input."),
          integrationComplexity: r(c.platformName ? "low" : "medium", c.platformName ? `${c.platformName} exposes content via its admin/API.` : "CMS not confirmed."),
          implementationEffort: r("small" as Effort, "A drafting workflow with a review queue."),
          operationalRisk: r("low", "Human approval before anything is published."),
          privacySensitivity: r("low", "Marketing and product data only."),
          runningCost: r("low", "Pay per generated draft."),
        },
        openQuestions: [catalogue ? "How many products are added or changed per month?" : "How often do you want to publish?", "Who approves content today?"],
      },
    };
  },

  search: (c) => {
    const { f } = c;
    const hasSearch = f.caps.has("site_search") || f.forms.search > 0;
    const big = f.textChars >= 25_000 || f.productPages >= 5 || f.supportPages >= 3;
    if (!hasSearch && !big) return { reject: "The site is small and has no search box, so intelligent search would add little over the navigation." };
    return {
      fit: 3 + (hasSearch ? 3 : 0) + (big ? 2 : 0) + (f.productPages >= 5 ? 1 : 0),
      draft: {
        title: hasSearch ? "Upgrade site search to understand natural-language questions" : "Add natural-language search across products and help content",
        businessProblem: "Keyword search misses synonyms, typos and questions, so visitors leave when they cannot find the right product or answer.",
        currentProcess: hasSearch ? `A search box exists${f.tech.byCategory.search ? ` (${f.tech.byCategory.search.join(", ")})` : ""}; results are keyword-based.` : "Visitors rely on menus to find content.",
        proposedCapability: "Semantic (meaning-based) search with spelling tolerance and short answer snippets, ranked by relevance and business rules.",
        howItWorks: "Content and products are converted to vector embeddings and indexed; queries are matched by meaning and combined with keyword scores. Optional: a short generated answer above results, citing pages.",
        integrationPoint: hasSearch ? `Replace the results provider behind the existing search box on ${c.surface}.` : `New search box/overlay on ${c.surface}.`,
        requiredData: uniq(["Published pages", f.productPages ? "Product feed (titles, attributes, stock)" : "", "Search logs (if available) to tune"]),
        requiredIntegrations: uniq([c.platformName ? `${c.platformName} content/product API or feed` : "Sitemap crawl", f.tech.byCategory.search ? `${f.tech.byCategory.search[0]} (existing search)` : ""]),
        dependencies: ["Content sync when pages/products change"],
        expectedBenefit: "More visitors find what they need, improving conversion and reducing support questions.",
        securityPrivacy: "Public content only; search queries are low-sensitivity but should not be stored with personal identifiers.",
        limitations: "Gains are largest on sites with many pages or products.",
        evidence: uniq([...c.capRefs("site_search"), ...c.techRefs("search"), ...c.capRefs("product_catalog"), ...c.capRefs("support_content")]).slice(0, 5),
        assessment: {
          businessValue: r(f.productPages >= 5 || f.model.includes("ecommerce") ? "high" : "medium", "Search quality directly affects findability and conversion."),
          dataReadiness: r("high", "The content to index is already public."),
          integrationComplexity: r(hasSearch ? "low" : "medium", hasSearch ? "Swapping the result provider keeps the existing UI." : "Needs a new UI component."),
          implementationEffort: r("medium" as Effort, "Indexing, relevance tuning and UI."),
          operationalRisk: r("low", "Worst case: less relevant results, easily rolled back."),
          privacySensitivity: r("low", "Public content."),
          runningCost: r("low", "Embedding and query costs are small."),
        },
        openQuestions: ["Do you have search logs or top 'no results' queries?"],
      },
    };
  },

  recommendations: (c) => {
    const { f } = c;
    if (!(f.caps.has("product_catalog") || f.model.includes("ecommerce"))) return { reject: "No product catalogue or online store was observed, so product recommendations do not apply." };
    return {
      fit: 5 + (f.caps.has("online_checkout") ? 2 : 0) + (f.productPages >= 5 ? 1 : 0),
      draft: {
        title: "Product recommendations (similar items, frequently bought together)",
        businessProblem: "Shoppers see a limited set of products and leave without discovering relevant alternatives or add-ons.",
        currentProcess: `Product pages are browsed via categories${f.tech.platform ? ` on ${f.tech.platform.name}` : ""}; personalised suggestions were not observed.`,
        proposedCapability: "Recommendations based on product similarity (works from day one) and, once order data is connected, on what customers buy together.",
        howItWorks: "Products are embedded by description/attributes for 'similar items'; order history adds co-purchase signals. Blocks render on product, cart and email templates.",
        integrationPoint: c.platformName ? `${c.platformName} product/cart templates via app, plugin or theme block.` : "Product page templates.",
        requiredData: ["Product catalogue", "Order history (for 'bought together')", "Stock/availability"],
        requiredIntegrations: [c.platformName ? `${c.platformName} products & orders API` : "Catalogue and order exports"],
        dependencies: ["Read access to orders", "Theme/template change to show blocks"],
        expectedBenefit: "Higher average order value and more products discovered per visit.",
        securityPrivacy: "Order history is personal data; use aggregated co-purchase signals and respect consent for personalisation.",
        limitations: "Small catalogues or low order volume limit the gain.",
        evidence: uniq([...c.capRefs("product_catalog"), ...c.capRefs("online_checkout"), ...c.techRefs("ecommerce")]).slice(0, 5),
        assessment: {
          businessValue: r(f.caps.has("online_checkout") ? "high" : "medium", f.caps.has("online_checkout") ? "Online orders mean recommendations can lift order value directly." : "Catalogue exists but online ordering is not confirmed."),
          dataReadiness: r("medium", "Catalogue is visible; order history is internal and unconfirmed."),
          integrationComplexity: r(c.platformName ? "low" : "medium", c.platformName ? `${c.platformName} supports recommendation apps/plugins.` : "Platform unconfirmed."),
          implementationEffort: r("medium" as Effort, "Data sync plus template blocks."),
          operationalRisk: r("low", "Recommendations are suggestions only."),
          privacySensitivity: r("medium", "Uses purchase behaviour."),
          runningCost: r("low", "Batch computation; low ongoing cost."),
        },
        openQuestions: ["How many orders per month, and is order data accessible?"],
      },
    };
  },

  personalization: (c) => {
    const { f } = c;
    if (!(f.model.includes("ecommerce") || f.caps.has("customer_accounts")) || !f.tech.byCategory.analytics) return { reject: "Personalisation needs behavioural data (analytics plus accounts or orders); that combination was not observed." };
    return {
      fit: 5,
      draft: {
        title: "Personalised content and offers for returning visitors",
        businessProblem: "Everyone sees the same pages and offers regardless of what they browsed or bought before.",
        currentProcess: `Analytics (${f.tech.byCategory.analytics.join(", ")}) records behaviour, but no personalisation was observed.`,
        proposedCapability: "Segment visitors by behaviour and show tailored banners, collections or emails, with AI choosing among approved variants.",
        howItWorks: "Behaviour and order signals build simple segments; a decisioning service picks the best approved variant per segment and learns from results (A/B tested).",
        integrationPoint: c.platformName ? `${c.platformName} theme sections and email tool.` : "Site templates and email tool.",
        requiredData: ["Analytics events", "Customer/order data", "Approved content variants"],
        requiredIntegrations: uniq([`${f.tech.byCategory.analytics[0]} export`, c.platformName ? `${c.platformName} customer API` : "", f.tech.byCategory.marketing_automation?.[0] ?? ""]),
        dependencies: ["Cookie consent in place", "Enough traffic to measure results"],
        expectedBenefit: "Higher conversion and repeat purchase from more relevant experiences.",
        securityPrivacy: "Behavioural profiling requires consent and clear privacy notices.",
        limitations: "Needs meaningful traffic; benefits are measured over weeks.",
        evidence: uniq([...c.techRefs("analytics"), ...c.capRefs("customer_accounts"), ...c.capRefs("online_checkout")]).slice(0, 5),
        assessment: {
          businessValue: r("medium", "Valuable once traffic is high enough to segment."),
          dataReadiness: r("medium", "Analytics is installed; customer data access unconfirmed."),
          integrationComplexity: r("medium", "Touches templates, analytics and possibly email."),
          implementationEffort: r("medium" as Effort, "Segments, variants and measurement."),
          operationalRisk: r("low", "Only approved variants are shown."),
          privacySensitivity: r("high", "Behavioural profiling of visitors."),
          runningCost: r("medium", "Ongoing decisioning and analytics costs."),
        },
        openQuestions: ["What is monthly traffic and repeat-visitor share?", "Is consent management in place?"],
      },
    };
  },

  document_processing: (c) => {
    const { f } = c;
    const docIndustry = f.industry && ["financial_services", "legal", "real_estate", "logistics", "healthcare", "recruitment", "manufacturing"].includes(f.industry.id);
    if (!f.caps.has("document_intake") && !docIndustry) return { reject: "No file uploads were observed and the industry is not document-heavy, so document processing is not indicated." };
    return {
      fit: 3 + (f.caps.has("document_intake") ? 4 : 0) + (docIndustry ? 2 : 0),
      draft: {
        title: "Automatic reading and data extraction from uploaded documents",
        businessProblem: `${f.caps.has("document_intake") ? "Files uploaded through the site" : `Documents typical for ${f.industry!.label.toLowerCase()}`} must be opened, read and re-typed into other systems.`,
        currentProcess: f.caps.has("document_intake") ? `${plural(f.forms.upload, "form")} accept uploads; processing afterwards is not visible publicly.` : "Not visible publicly.",
        proposedCapability: "Extract key fields (names, dates, amounts, IDs), classify the document type, and flag missing information — with confidence scores and human review for low-confidence cases.",
        howItWorks: "Uploads go to secure storage; an extraction model reads text/scans, returns structured fields validated against rules, and pushes them to the target system or a review queue.",
        integrationPoint: f.caps.has("document_intake") ? "The existing upload form's submission handler/webhook." : "The inbox or portal where documents arrive (to be confirmed).",
        requiredData: ["Sample documents of each type", "Field list and validation rules"],
        requiredIntegrations: ["Target system for extracted data (CRM, ERP, spreadsheet)"],
        dependencies: ["Secure document storage", "Sample set to measure accuracy"],
        expectedBenefit: "Less manual data entry, faster processing and fewer typing errors.",
        securityPrivacy: "Documents often contain personal or financial data: encrypt, restrict access, and use a provider that does not train on inputs.",
        limitations: "Handwriting and poor scans reduce accuracy; review stays necessary for edge cases.",
        evidence: uniq([...c.capRefs("document_intake"), ...(f.industry ? c.citer.find(f.industry.strong, { max: 2 }) : [])]).slice(0, 5),
        assessment: {
          businessValue: r(f.caps.has("document_intake") ? "high" : "medium", "Manual document handling is costly and slow."),
          dataReadiness: r(f.caps.has("document_intake") ? "medium" : "low", "Documents exist but samples are not yet confirmed."),
          integrationComplexity: r("medium", "Depends on where extracted data must go."),
          implementationEffort: r("medium" as Effort, "Extraction schema, validation and review flow."),
          operationalRisk: r("medium", "Wrong extractions must be caught before use."),
          privacySensitivity: r("high", "Documents usually contain personal data."),
          runningCost: r("medium", "Per-page processing costs."),
        },
        openQuestions: ["Which document types arrive, and how many per month?", "Where does the extracted data need to go?"],
      },
    };
  },

  extraction_classification: (c) => {
    const { f } = c;
    const reviews = f.tech.byCategory.reviews_ugc;
    if (!reviews) return { reject: f.forms.lead ? "Enquiry classification is already covered by the enquiry-triage opportunity." : "No reviews, user content or high-volume text inputs were observed to classify." };
    return {
      fit: 6,
      draft: {
        title: `Review and feedback analysis (${reviews[0]})`,
        businessProblem: "Customer reviews contain product and service insights that nobody has time to read systematically.",
        currentProcess: `Reviews are collected with ${reviews.join(", ")}; analysis is not visible publicly.`,
        proposedCapability: "Classify reviews by topic and sentiment, surface recurring issues, and draft responses to negative reviews for approval.",
        howItWorks: "Reviews are pulled via the review platform API, classified and summarised weekly; alerts fire for urgent negative feedback.",
        integrationPoint: `${reviews[0]} API/export.`,
        requiredData: ["Review text and ratings"],
        requiredIntegrations: [`${reviews[0]} API`],
        dependencies: ["API access to the review platform"],
        expectedBenefit: "Spot product or service issues early and respond faster to unhappy customers.",
        securityPrivacy: "Reviews are public but may contain names; keep analysis internal.",
        limitations: "Low review volume limits insight.",
        evidence: c.techRefs("reviews_ugc"),
        assessment: {
          businessValue: r("medium", "Insight and reputation benefits."),
          dataReadiness: r("high", "Reviews already exist in a structured platform."),
          integrationComplexity: r("low", "Review platforms provide APIs/exports."),
          implementationEffort: r("small" as Effort, "Classification plus a weekly summary."),
          operationalRisk: r("low", "Internal analysis; replies approved by staff."),
          privacySensitivity: r("low", "Public review content."),
          runningCost: r("low", "Small text volumes."),
        },
        openQuestions: ["How many reviews arrive per month?"],
      },
    };
  },

  reporting: (c) => {
    const { f } = c;
    const sources = uniq([...(f.tech.byCategory.analytics ?? []), ...(f.tech.byCategory.crm ?? []), ...(f.tech.byCategory.ecommerce ?? [])]);
    if (!f.tech.byCategory.analytics || sources.length < 1 || !(f.forms.lead || f.caps.has("online_checkout"))) return { reject: "Reporting automation needs both data sources (analytics, CRM or orders) and a clear conversion goal; not enough was observed." };
    return {
      fit: 4 + Math.min(sources.length, 3),
      draft: {
        title: "Plain-language weekly performance report (traffic → enquiries/orders)",
        businessProblem: "Numbers sit in separate tools; owners rarely get a clear weekly answer to “what changed and why?”.",
        currentProcess: `Data is collected in ${listJoin(sources, 4)}; manual reporting is assumed (not visible publicly).`,
        proposedCapability: "An automated weekly summary that pulls key metrics, explains notable changes in plain language, and lists suggested actions — every number linked to its source.",
        howItWorks: "Scheduled job reads metrics through APIs, computes changes deterministically, then AI writes the explanation from the computed figures only.",
        integrationPoint: `Read-only API connections to ${listJoin(sources, 4)}; report delivered by email or Slack.`,
        requiredData: ["Analytics metrics", f.caps.has("online_checkout") ? "Orders/revenue" : "Enquiry counts"],
        requiredIntegrations: sources.map((s) => `${s} API (read-only)`),
        dependencies: ["API credentials with read-only scope", "Agreed KPIs"],
        expectedBenefit: "Faster, better decisions with less time spent assembling reports.",
        securityPrivacy: "Aggregated metrics only; no personal data needed.",
        limitations: "Explains correlations, not proven causes.",
        evidence: uniq([...c.techRefs("analytics"), ...c.techRefs("crm"), ...c.capRefs("lead_capture_forms"), ...c.capRefs("online_checkout")]).slice(0, 5),
        assessment: {
          businessValue: r("medium", "Saves reporting time and surfaces issues earlier."),
          dataReadiness: r("high", `${f.tech.byCategory.analytics.join(", ")} is installed, so data already exists.`),
          integrationComplexity: r("low", "Read-only APIs."),
          implementationEffort: r("small" as Effort, "One scheduled job and a report template."),
          operationalRisk: r("low", "Internal, read-only."),
          privacySensitivity: r("low", "Aggregated metrics."),
          runningCost: r("low", "One run per week."),
        },
        openQuestions: ["Which 5 metrics matter most to the owner?"],
      },
    };
  },

  agent: (c) => {
    const { f } = c;
    const apiPlatform = f.tech.byCategory.ecommerce?.[0] ?? (f.tech.byCategory.forms_scheduling?.[0] || null);
    if (!(f.caps.has("booking") || (f.caps.has("online_checkout") && f.caps.has("customer_accounts")))) return { reject: "No bookings or customer order accounts were observed, so there are no clear actions for an agent to take." };
    return {
      fit: 4 + (apiPlatform ? 2 : 0) + (f.caps.has("booking") ? 1 : 0),
      draft: {
        title: f.caps.has("booking") ? "Booking agent: check availability, book and reschedule in chat" : "Order-status & returns agent for signed-in customers",
        businessProblem: f.caps.has("booking") ? "Customers wanting to book, change or cancel often need staff help or several steps." : "“Where is my order?” and return requests take staff time.",
        currentProcess: f.caps.has("booking") ? "Bookings happen via a booking page/link." : "Customers sign in and view orders, or contact support.",
        proposedCapability: "An AI agent that performs a small set of permitted actions through the real system's API, confirming each action with the customer, with full logs.",
        howItWorks: "The agent can only call specific tools (check availability/order, create/change booking, start return). Each action is confirmed, logged and reversible; anything else goes to a person.",
        integrationPoint: apiPlatform ? `${apiPlatform} API, exposed through the website assistant.` : "The booking/order system's API (to be confirmed).",
        requiredData: ["Live availability or order status (via API)"],
        requiredIntegrations: [apiPlatform ? `${apiPlatform} API` : "Booking/order system API"],
        dependencies: ["API with fine-grained permissions", "Customer authentication", "Audit log"],
        expectedBenefit: "24/7 self-service for routine actions and less staff time on simple requests.",
        securityPrivacy: "Acts on customer data: strict authentication, least-privilege API keys, confirmation for every action.",
        limitations: "Only worth it with steady booking/order volume; start after a read-only assistant proves value.",
        evidence: uniq([...c.capRefs("booking"), ...c.capRefs("online_checkout"), ...c.capRefs("customer_accounts"), ...c.techRefs("forms_scheduling")]).slice(0, 5),
        assessment: {
          businessValue: r("medium", "Saves time on routine requests once volume is meaningful."),
          dataReadiness: r(apiPlatform ? "medium" : "low", apiPlatform ? `${apiPlatform} provides the data through its API.` : "System behind bookings/orders not confirmed."),
          integrationComplexity: r(apiPlatform ? "medium" : "high", "Write access to live systems is required."),
          implementationEffort: r("large" as Effort, "Tools, permissions, confirmation flows and testing."),
          operationalRisk: r("high", "Takes real actions on customer bookings/orders."),
          privacySensitivity: r("high", "Accesses customer records."),
          runningCost: r("medium", "Multi-step conversations cost more per session."),
        },
        openQuestions: ["Which actions should the agent be allowed to take?", "Does the booking/order system offer an API with limited permissions?"],
      },
    };
  },

  predictive_analytics: (c) => {
    const { f } = c;
    if (!(f.caps.has("online_checkout") || f.caps.has("booking")) || !f.tech.byCategory.analytics) return { reject: "No transaction or booking history plus analytics was observed, which forecasting needs." };
    return {
      fit: 5,
      draft: {
        title: f.caps.has("booking") ? "Demand forecasting for bookings and staffing" : "Sales & stock demand forecasting",
        businessProblem: "Planning stock, staff or promotions relies on gut feel rather than expected demand.",
        currentProcess: "Not visible publicly.",
        proposedCapability: "Forecast demand per week/product/service from history, seasonality and promotions, with confidence ranges.",
        howItWorks: "Historical orders/bookings are exported; a forecasting model (classical time-series, not an LLM) predicts demand; results feed a simple dashboard.",
        integrationPoint: c.platformName ? `${c.platformName} order/booking export (read-only).` : "Order/booking exports.",
        requiredData: ["At least 12–24 months of orders or bookings", "Promotion calendar"],
        requiredIntegrations: [c.platformName ? `${c.platformName} API` : "Data export"],
        dependencies: ["Clean historical data"],
        expectedBenefit: "Fewer stock-outs/over-stock or better staffing.",
        securityPrivacy: "Aggregated history; low personal-data needs.",
        limitations: "Needs enough clean history; new businesses benefit little.",
        evidence: uniq([...c.capRefs("online_checkout"), ...c.capRefs("booking"), ...c.techRefs("analytics")]).slice(0, 4),
        assessment: {
          businessValue: r("medium", "Useful for planning-heavy operations."),
          dataReadiness: r("low", "Historical data is internal and unconfirmed."),
          integrationComplexity: r("medium", "Needs data export pipeline."),
          implementationEffort: r("medium" as Effort, "Data preparation dominates."),
          operationalRisk: r("low", "Advisory output."),
          privacySensitivity: r("low", "Aggregated data."),
          runningCost: r("low", "Periodic batch jobs."),
        },
        openQuestions: ["How many months of order/booking history exist, and where?"],
      },
    };
  },

  operational_intelligence: (c) => {
    const { f } = c;
    const streams = [f.forms.lead && "enquiries", f.caps.has("online_checkout") && "orders", f.caps.has("booking") && "bookings", (f.tech.byCategory.live_chat || f.caps.has("support_content")) && "support"].filter(Boolean) as string[];
    if (streams.length < 3) return { reject: "Fewer than three operational streams (enquiries, orders, bookings, support) were observed, so a cross-operations copilot is premature." };
    return {
      fit: 5,
      draft: {
        title: `Operations copilot across ${listJoin(streams, 4)}`,
        businessProblem: `Information about ${listJoin(streams, 4)} lives in different places, so problems are noticed late.`,
        currentProcess: "Not visible publicly.",
        proposedCapability: "A single internal assistant/dashboard that answers questions across operational data and flags anomalies (e.g. enquiry drop, delayed orders).",
        howItWorks: "Read-only connectors sync key records; deterministic rules detect anomalies; AI answers staff questions from the synced data with links to records.",
        integrationPoint: "Read-only connections to the systems behind the website (to be confirmed).",
        requiredData: streams.map((s) => `${s[0].toUpperCase()}${s.slice(1)} records`),
        requiredIntegrations: ["APIs of each operational system"],
        dependencies: ["Inventory of internal systems", "Data access agreements"],
        expectedBenefit: "Earlier detection of issues and faster answers for the team.",
        securityPrivacy: "Combines several data sources: role-based access and audit logs required.",
        limitations: "Highest value only after simpler automations are in place.",
        evidence: uniq([...c.capRefs("lead_capture_forms"), ...c.capRefs("online_checkout"), ...c.capRefs("booking"), ...c.capRefs("support_content")]).slice(0, 5),
        assessment: {
          businessValue: r("medium", "Valuable for growing operations."),
          dataReadiness: r("low", "Internal systems are not visible publicly."),
          integrationComplexity: r("high", "Several systems to connect."),
          implementationEffort: r("large" as Effort, "Multiple integrations and access control."),
          operationalRisk: r("medium", "Internal decisions may rely on it."),
          privacySensitivity: r("high", "Aggregates customer data across systems."),
          runningCost: r("medium", "Several syncs and an always-on service."),
        },
        openQuestions: ["Which systems hold enquiries, orders, bookings and support today?"],
      },
    };
  },

  modernization: (c) => {
    const legacy = c.input.technologies.filter((t) => t.certainty !== "possible" && /asp\.net web ?forms|coldfusion|classic asp|joomla|magento 1|oscommerce|drupal 7/i.test(t.label));
    if (!legacy.length) return { reject: "No legacy platform constraints were detected; AI can be added through the current platform's extension points." };
    return {
      fit: 5,
      draft: {
        title: `AI-ready integration layer in front of ${legacy[0].label}`,
        businessProblem: `${legacy[0].label} makes it harder to connect modern services safely.`,
        currentProcess: `The site runs on ${legacy.map((l) => l.label).join(", ")}.`,
        proposedCapability: "A thin, secure API layer that exposes the data AI features need without rewriting the existing system.",
        howItWorks: "A small service reads from the existing database/exports and provides clean APIs; AI features use those APIs only.",
        integrationPoint: "Server-side, next to the existing platform.",
        requiredData: ["Database or export access"],
        requiredIntegrations: ["Existing platform database/export"],
        dependencies: ["Hosting access", "Data model documentation"],
        expectedBenefit: "Makes every later AI feature cheaper and safer, without a rebuild.",
        securityPrivacy: "New API surface must be authenticated and least-privilege.",
        limitations: "Does not itself deliver an end-user feature.",
        evidence: legacy.flatMap((l) => l.refs).slice(0, 4),
        assessment: {
          businessValue: r("medium", "Enabler for other opportunities."),
          dataReadiness: r("medium", "Data exists in the current system."),
          integrationComplexity: r("high", "Legacy systems often lack APIs."),
          implementationEffort: r("medium" as Effort, "Scoped to the data the AI features need."),
          operationalRisk: r("medium", "Touches production data access."),
          privacySensitivity: r("medium", "Depends on the data exposed."),
          runningCost: r("low", "Small service."),
        },
        openQuestions: ["Do we have database/hosting access to the current platform?"],
      },
    };
  },
};

/** Product-domain wording for a store's shopping assistant, from words that recur in the site's own text. */
function shoppingAssistantTitle(input: LocalInput): string {
  const text = input.pages.slice(0, 15).map((p) => `${p.title ?? ""} ${p.headings.join(" ")}`).join(" ").toLowerCase();
  if (/\b(skin ?care|serum|moisturi[sz]er|cleanser|skin type)\b/.test(text)) return "Skin-type & routine shopping assistant";
  if (/\b(shoes?|sneakers?|apparel|clothing|dress(es)?|jeans|fashion)\b/.test(text)) return "Size & style shopping assistant";
  if (/\b(furniture|sofas?|mattress(es)?|home decor)\b/.test(text)) return "Room & style shopping assistant";
  if (/\b(supplements?|vitamins?|protein)\b/.test(text)) return "Goal-based product finder & shopping assistant";
  return "Shopping assistant for product, size & delivery questions";
}

export function discoverOpportunities(input: LocalInput, f: BusinessFacts, citer: Citer, sufficiency: string): OpportunitiesOutput {
  const capRefs = (k: string) => input.capabilities.find((x) => x.key === k)?.refs.slice(0, 3) ?? [];
  const techRefs = (cat: string) => input.technologies.filter((t) => t.category === cat && t.certainty !== "possible").flatMap((t) => t.refs).slice(0, 3);
  const platformName = f.tech.platform?.name ?? null;
  const surface = f.tech.platform ? `the ${f.tech.platform.name} site${f.tech.platform.integration ? ` (${f.tech.platform.integration.split(",")[0]})` : ""}` : "the website (a small embedded script; platform not confirmed)";
  const ctx: Ctx = { f, input, citer, capRefs, techRefs, surface, platformName };

  const proposals: OpportunityDraft[] = [];
  const notRecommended: OpportunitiesOutput["notRecommended"] = [];
  const scored: { id: string; fit: number; draft: Candidate["draft"] }[] = [];
  for (const cat of CATALOGUE) {
    const rule = RULES[cat.id];
    if (!rule) continue;
    const res = rule(ctx);
    if ("reject" in res) notRecommended.push({ categoryId: cat.id as OpportunityDraft["categoryId"], reason: res.reject });
    else if (res.fit + (objectiveMatches(input.objective, cat.id) ? 1 : 0) < 5 || !res.draft.evidence.length) notRecommended.push({ categoryId: cat.id as OpportunityDraft["categoryId"], reason: res.draft.evidence.length ? "Some signals exist, but not enough to recommend it now." : "No supporting evidence on the analysed pages." });
    else scored.push({ id: cat.id, fit: res.fit + (objectiveMatches(input.objective, cat.id) ? 2 : 0), draft: res.draft });
  }
  scored.sort((a, b) => b.fit - a.fit);
  for (const s of scored.slice(0, 7)) {
    const connection = s.draft.connection ?? CATALOGUE.find((c) => c.id === s.id)!.defaultConnection;
    proposals.push({ categoryId: s.id as OpportunityDraft["categoryId"], ...s.draft, connection, evidence: s.draft.evidence.slice(0, 8) });
  }
  for (const s of scored.slice(7)) notRecommended.push({ categoryId: s.id as OpportunityDraft["categoryId"], reason: "Lower priority than the opportunities listed; revisit after those." });

  const advisable = sufficiency !== "insufficient" && proposals.length > 0;
  const overallRationale = advisable
    ? `${f.name} shows ${listJoin(describeSignals(f), 4)}. These support ${plural(proposals.length, "opportunity", "opportunities")}; ${plural(notRecommended.length, "category", "categories")} were rejected because the evidence does not support them.`
    : sufficiency === "insufficient"
      ? "The public website does not provide enough information to recommend AI integrations responsibly. Answer the open questions or provide documentation and re-run."
      : "None of the AI capability categories is supported by the observed evidence. Improving the basics (content, forms, data capture) comes first.";
  return { opportunities: proposals, notRecommended, aiIntegrationAdvisable: advisable, overallRationale: overallRationale.slice(0, 600) };
}

function describeSignals(f: BusinessFacts): string[] {
  const s: string[] = [];
  if (f.forms.lead) s.push(`${plural(f.forms.lead, "enquiry form")}`);
  if (f.caps.has("online_checkout")) s.push("online ordering");
  if (f.caps.has("booking")) s.push("online booking");
  if (f.caps.has("support_content")) s.push("published help content");
  if (f.tech.byCategory.live_chat) s.push(`live chat (${f.tech.byCategory.live_chat[0]})`);
  if (f.caps.has("product_catalog")) s.push("a product catalogue");
  if (f.caps.has("content_library")) s.push("a content library");
  if (f.tech.platform) s.push(`a ${f.tech.platform.name} platform with documented extension points`);
  return s.length ? s : ["limited interactive features"];
}
