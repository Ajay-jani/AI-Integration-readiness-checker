/**
 * The curated catalogue of AI capability categories. The model may only propose opportunities inside
 * these categories, and must cite evidence for each. Categories with no supporting evidence are not suggested.
 */
export interface CapabilityCategory {
  id: string;
  name: string;
  description: string;
  typicalPrerequisites: string[];
  goodFitWhen: string;
  poorFitWhen: string;
  /** How it usually connects to an existing site without a rebuild (plan §5: API, webhook or embeddable component). */
  defaultConnection: "api" | "webhook" | "embed";
}

export const CATALOGUE_VERSION = "catalogue@2026.12.3";

export const CATALOGUE: CapabilityCategory[] = [
  {
    id: "assistant",
    name: "AI chatbot / intelligent assistant",
    description: "Conversational assistant answering visitor or customer questions from the business's own content.",
    typicalPrerequisites: ["Accurate, current knowledge content (FAQs, policies, product/service info)", "Escalation path to a human", "Place to embed (site widget, existing chat tool)"],
    goodFitWhen: "Many repetitive pre-sales/support questions; FAQ/help content exists; chat or contact forms are present.",
    poorFitWhen: "Very low traffic, little written content, or advice that needs licensed professionals.",
    defaultConnection: "embed",
  },
  {
    id: "agent",
    name: "AI agent (takes actions)",
    description: "Agent that performs multi-step tasks through the business's systems (book, update order, create ticket).",
    typicalPrerequisites: ["APIs for the systems it acts on", "Authentication and permission model", "Audit logging and human approval for risky actions"],
    goodFitWhen: "Clear, repeatable workflows with API-accessible systems (e.g. booking, order status, CRM updates).",
    poorFitWhen: "No APIs, ambiguous processes, or high-risk irreversible actions.",
    defaultConnection: "api",
  },
  {
    id: "generative_content",
    name: "Generative AI for content",
    description: "Drafting product descriptions, marketing copy, proposals, or localisation with human review.",
    typicalPrerequisites: ["Brand/tone guidelines", "Review workflow", "Source data (catalogue, specs)"],
    goodFitWhen: "Large or growing catalogue/content library; frequent publishing; multiple languages.",
    poorFitWhen: "Small static site with rarely changing content.",
    defaultConnection: "api",
  },
  {
    id: "search",
    name: "Intelligent (semantic) search",
    description: "Natural-language search over products, documentation or knowledge base.",
    typicalPrerequisites: ["Indexable content source/API", "Search UI integration point"],
    goodFitWhen: "Large catalogue or documentation; existing basic search; many pages.",
    poorFitWhen: "Fewer than a few dozen items/pages.",
    defaultConnection: "embed",
  },
  {
    id: "document_processing",
    name: "Document processing",
    description: "Extracting data from uploaded documents (forms, invoices, CVs, applications).",
    typicalPrerequisites: ["Document intake channel", "Target system to receive extracted data", "Data protection controls"],
    goodFitWhen: "Forms with file uploads, applications, quotes from documents, back-office paperwork.",
    poorFitWhen: "No document-heavy processes are visible.",
    defaultConnection: "api",
  },
  {
    id: "workflow_automation",
    name: "Workflow automation",
    description: "AI-assisted routing, triage and processing of inbound requests (leads, enquiries, tickets).",
    typicalPrerequisites: ["Inbound channel (forms, email, chat)", "Destination system (CRM, helpdesk)", "Routing rules / categories"],
    goodFitWhen: "Contact/quote forms, multiple services or departments, CRM/helpdesk in use.",
    poorFitWhen: "Very low inbound volume.",
    defaultConnection: "webhook",
  },
  {
    id: "predictive_analytics",
    name: "Predictive analytics",
    description: "Forecasting demand, churn, lead scoring from historical data.",
    typicalPrerequisites: ["Historical transactional data (months/years)", "Data access (export or API)", "Someone to act on predictions"],
    goodFitWhen: "eCommerce or subscription business with order/customer history; CRM with pipeline data.",
    poorFitWhen: "No evidence of structured historical data.",
    defaultConnection: "api",
  },
  {
    id: "personalization",
    name: "Personalisation",
    description: "Tailoring content, offers or journeys to the visitor/customer.",
    typicalPrerequisites: ["Behavioural or customer data", "Consent management", "Content variants"],
    goodFitWhen: "eCommerce, many segments/offerings, logged-in customers, analytics in place.",
    poorFitWhen: "Single-offer sites with little traffic.",
    defaultConnection: "embed",
  },
  {
    id: "recommendations",
    name: "Recommendation system",
    description: "Product/content recommendations (related items, bundles, next best action).",
    typicalPrerequisites: ["Catalogue with attributes", "Interaction or order data", "Storefront integration point"],
    goodFitWhen: "Catalogue of many products or articles; cart/checkout present.",
    poorFitWhen: "Few products or services.",
    defaultConnection: "embed",
  },
  {
    id: "support_automation",
    name: "Customer support automation",
    description: "Ticket triage, suggested replies, self-service deflection, support knowledge upkeep.",
    typicalPrerequisites: ["Support channel/helpdesk", "Historical tickets or FAQ content"],
    goodFitWhen: "Help centre, support pages, live chat or helpdesk tools detected.",
    poorFitWhen: "No visible support function.",
    defaultConnection: "webhook",
  },
  {
    id: "reporting",
    name: "Intelligent reporting",
    description: "Natural-language summaries and Q&A over business data and KPIs.",
    typicalPrerequisites: ["Data sources with API/export", "Defined KPIs"],
    goodFitWhen: "Analytics/CRM/eCommerce platforms in use; operations teams need regular reports.",
    poorFitWhen: "No evidence of data systems.",
    defaultConnection: "api",
  },
  {
    id: "extraction_classification",
    name: "Data extraction & classification",
    description: "Classifying and tagging records (enquiries, products, reviews) and extracting structured fields.",
    typicalPrerequisites: ["Source records", "Taxonomy", "Destination for structured output"],
    goodFitWhen: "Many enquiries, reviews, products or listings needing categorisation.",
    poorFitWhen: "Small volumes handled easily by hand.",
    defaultConnection: "api",
  },
  {
    id: "modernization",
    name: "Existing application modernisation",
    description: "Adding AI features into the existing app/platform via APIs, plugins or a sidecar service - without a rebuild.",
    typicalPrerequisites: ["Extension mechanism (API, plugins, app framework)", "Access to code or platform admin"],
    goodFitWhen: "Platform with known extension points (Shopify apps, WordPress plugins, custom Next.js app).",
    poorFitWhen: "Closed platform with no extension points.",
    defaultConnection: "api",
  },
  {
    id: "operational_intelligence",
    name: "AI-powered operational intelligence",
    description: "Monitoring operations (inventory, bookings, SLAs) and surfacing anomalies or actions.",
    typicalPrerequisites: ["Operational data feeds", "Clear owner for alerts"],
    goodFitWhen: "Inventory, bookings, logistics or service operations visible.",
    poorFitWhen: "Purely informational website.",
    defaultConnection: "api",
  },
];

export const CATEGORY_IDS = CATALOGUE.map((c) => c.id) as [string, ...string[]];
export const CATEGORY_BY_ID = new Map(CATALOGUE.map((c) => [c.id, c]));
