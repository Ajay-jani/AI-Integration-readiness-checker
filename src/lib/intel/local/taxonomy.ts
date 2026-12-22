import type { BUSINESS_MODELS } from "../schemas";

/**
 * Industry taxonomy for the local analyst. Each industry has weighted cue phrases; scoring happens over
 * titles, headings, meta descriptions, navigation and body text (see business.ts). Version with LOCAL_ANALYST_VERSION.
 */
export interface Industry {
  id: string;
  label: string;
  /** strong cues: phrases that almost only this industry uses */
  strong: string[];
  /** supporting cues */
  weak: string[];
  /** default business model when nothing more specific is detected */
  model: (typeof BUSINESS_MODELS)[number];
}

export const INDUSTRIES: Industry[] = [
  {
    id: "software_services",
    label: "Software & digital services",
    strong: ["software development", "web development", "app development", "development company", "custom software", "web design", "mobile app development", "ecommerce development", "digital agency", "it services", "software company", "saas development", "ui/ux design", "headless cms", "shopify development", "wordpress development"],
    weak: ["developers", "tech stack", "portfolio", "case studies", "agile", "frontend", "backend", "api", "web apps", "integration", "maintenance"],
    model: "agency",
  },
  {
    id: "saas",
    label: "Software as a service (SaaS)",
    strong: ["free trial", "start free trial", "per user per month", "per month billed", "billed annually", "pricing plans", "api documentation", "integrations marketplace", "request a demo", "book a demo", "no credit card required", "project management software", "project management tool", "free plan", "sign up free", "try it free", "per user", "unlimited users"],
    weak: ["dashboard", "platform", "workspace", "automate", "teams", "workflow", "analytics", "integrations", "plans", "onboarding"],
    model: "saas",
  },
  {
    id: "retail_ecommerce",
    label: "Retail & ecommerce",
    strong: ["add to cart", "add to bag", "shop now", "free shipping", "free delivery", "shopping cart", "checkout", "new arrivals", "best sellers", "size guide", "returns and exchanges", "shop all"],
    weak: ["collection", "sale", "products", "order", "shipping", "returns", "gift", "brand", "store", "price"],
    model: "b2c_ecommerce",
  },
  {
    id: "restaurant_food",
    label: "Restaurants & food",
    strong: ["our menu", "view menu", "table reservation", "book a table", "order online", "takeaway", "dine in", "restaurant", "cafe", "catering", "bakery"],
    weak: ["menu", "chef", "cuisine", "dishes", "delivery", "breakfast", "lunch", "dinner", "food"],
    model: "hospitality",
  },
  {
    id: "hospitality_travel",
    label: "Hospitality & travel",
    strong: ["book your stay", "check availability", "rooms and suites", "hotel", "resort", "guest house", "tour packages", "holiday packages", "travel agency", "check-in"],
    weak: ["rooms", "stay", "guests", "amenities", "spa", "tours", "travel", "destinations", "booking", "nights"],
    model: "hospitality",
  },
  {
    id: "tours_activities",
    label: "Tours & activities",
    strong: ["guided tour", "guided tours", "boat tour", "boat tours", "van tour", "bus tour", "walking tour", "canoe tour", "kayak tour", "eco tour", "eco tours", "tour operator", "sightseeing", "excursions", "departs from", "book your tour", "things to do", "day trips"],
    weak: ["tours", "tour", "adventure", "paddle", "paddling", "naturalist", "captain", "trip", "explore", "visitors", "tickets", "outdoor"],
    model: "hospitality",
  },
  {
    id: "healthcare",
    label: "Healthcare",
    strong: ["book an appointment", "our doctors", "patients", "clinic", "hospital", "dental", "dentist", "physiotherapy", "medical centre", "medical center", "healthcare provider", "treatments"],
    weak: ["health", "care", "treatment", "therapy", "specialists", "diagnosis", "surgery", "wellness", "appointment"],
    model: "healthcare",
  },
  {
    id: "education",
    label: "Education & training",
    strong: ["admissions", "enroll now", "enrol now", "our courses", "online courses", "curriculum", "students", "university", "school", "academy", "e-learning", "certification courses"],
    weak: ["courses", "learn", "training", "classes", "teachers", "learning", "programs", "programmes", "study"],
    model: "education",
  },
  {
    id: "real_estate",
    label: "Real estate",
    strong: ["properties for sale", "property for sale", "for rent", "real estate", "estate agents", "property listings", "realtor", "apartments for sale", "find a property", "property management"],
    weak: ["properties", "listings", "homes", "apartments", "villas", "bedrooms", "rent", "mortgage", "property"],
    model: "real_estate",
  },
  {
    id: "automotive",
    label: "Automotive",
    strong: ["test drive", "car dealership", "used cars", "new cars", "vehicle service", "auto parts", "car rental", "dealership"],
    weak: ["vehicles", "cars", "models", "service center", "parts", "finance offers", "auto"],
    model: "b2c_ecommerce",
  },
  {
    id: "financial_services",
    label: "Financial services",
    strong: ["home loans", "personal loans", "insurance policy", "wealth management", "financial planning", "accounting services", "tax returns", "bookkeeping", "investment advice", "credit card"],
    weak: ["finance", "loans", "insurance", "investment", "banking", "tax", "accounting", "credit", "interest rate"],
    model: "financial_services",
  },
  {
    id: "legal",
    label: "Legal services",
    strong: ["law firm", "attorneys", "lawyers", "practice areas", "legal services", "solicitors", "litigation", "free consultation"],
    weak: ["legal", "court", "case", "counsel", "rights", "claims"],
    model: "b2b_services",
  },
  {
    id: "manufacturing",
    label: "Manufacturing & industrial",
    strong: ["manufacturer", "manufacturing", "industrial", "machinery", "factory", "oem", "iso 9001", "exporter", "production capacity", "raw materials"],
    weak: ["products", "quality", "engineering", "components", "equipment", "supplier", "export", "specifications"],
    model: "manufacturing",
  },
  {
    id: "construction_home",
    label: "Construction & home services",
    strong: ["construction company", "general contractor", "renovation", "remodeling", "plumbing", "roofing", "hvac", "electrician", "interior design", "architects"],
    weak: ["projects", "build", "homes", "repair", "installation", "design", "residential", "commercial"],
    model: "local_services",
  },
  {
    id: "logistics",
    label: "Logistics & transport",
    strong: ["freight", "logistics", "courier", "track your shipment", "shipment tracking", "warehousing", "supply chain", "fleet management", "last mile"],
    weak: ["shipping", "delivery", "transport", "cargo", "warehouse", "trucking"],
    model: "b2b_services",
  },
  {
    id: "marketing_creative",
    label: "Marketing & creative services",
    strong: ["marketing agency", "creative agency", "branding agency", "seo services", "social media marketing", "digital marketing", "content marketing", "ppc"],
    weak: ["branding", "campaigns", "marketing", "creative", "social media", "advertising", "content"],
    model: "agency",
  },
  {
    id: "nonprofit",
    label: "Non-profit",
    strong: ["donate now", "make a donation", "volunteer", "charity", "non-profit", "nonprofit", "ngo", "our mission", "fundraising"],
    weak: ["donate", "community", "support our", "impact", "foundation", "cause"],
    model: "nonprofit",
  },
  {
    id: "media_publishing",
    label: "Media & publishing",
    strong: ["latest news", "breaking news", "editorial", "magazine", "podcast", "newsletter subscription", "subscribe to read"],
    weak: ["articles", "news", "stories", "authors", "subscribe", "episodes"],
    model: "media_publishing",
  },
  {
    id: "beauty_wellness",
    label: "Beauty, wellness & fitness",
    strong: ["beauty salon", "hair salon", "spa treatments", "skincare", "gym membership", "fitness classes", "yoga classes", "personal training"],
    weak: ["beauty", "salon", "spa", "fitness", "gym", "yoga", "wellness", "massage"],
    model: "local_services",
  },
  {
    id: "recruitment",
    label: "Recruitment & HR",
    strong: ["recruitment agency", "staffing", "job seekers", "post a job", "find jobs", "talent acquisition", "hiring solutions"],
    weak: ["jobs", "candidates", "employers", "careers", "hiring", "recruitment"],
    model: "b2b_services",
  },
  {
    id: "consulting",
    label: "Consulting & professional services",
    strong: ["consulting firm", "management consulting", "advisory services", "business consulting", "consultancy"],
    weak: ["consulting", "advisory", "strategy", "solutions", "clients", "expertise", "enterprise"],
    model: "b2b_services",
  },
];

/** Customer-segment cue patterns. `label` is what we print; `cues` are matched as whole phrases. */
export const SEGMENTS: { label: string; cues: string[] }[] = [
  { label: "Small and medium businesses", cues: ["small businesses", "small business", "smbs", "smes", "growing businesses", "startups and small", "small and medium"] },
  { label: "Startups", cues: ["startups", "start-ups", "founders"] },
  { label: "Enterprises", cues: ["enterprise clients", "enterprises", "large organisations", "large organizations", "fortune 500"] },
  { label: "Retailers and brands", cues: ["retailers", "online stores", "ecommerce brands", "d2c brands", "merchants"] },
  { label: "Consumers / shoppers", cues: ["shoppers", "customers who", "for women", "for men", "for kids", "families"] },
  { label: "Patients", cues: ["patients"] },
  { label: "Students and learners", cues: ["students", "learners"] },
  { label: "Homeowners", cues: ["homeowners", "home owners"] },
  { label: "Property buyers, sellers and tenants", cues: ["buyers and sellers", "tenants", "landlords", "home buyers"] },
  { label: "Travellers and guests", cues: ["travellers", "travelers", "guests"] },
  { label: "Developers and technical teams", cues: ["developers", "engineering teams", "dev teams"] },
  { label: "Agencies", cues: ["for agencies", "agencies and freelancers"] },
  { label: "Healthcare organisations", cues: ["healthcare providers", "clinics and hospitals"] },
  { label: "Non-profits", cues: ["nonprofits", "non-profits", "charities"] },
  { label: "B2B buyers", cues: ["b2b", "wholesale", "trade customers", "distributors", "dealers"] },
];

/** Headings that describe page structure rather than an offering. */
export const GENERIC_HEADINGS = new RegExp(
  "^(home|about( us)?|our (story|team|mission|vision|values|clients|services|work|process|approach|products|blog)|services|products|solutions|contact( us)?|get in touch|faqs?|frequently asked questions|testimonials|reviews|blog|news|latest (news|posts|articles)|why (choose|us|work with).*|how (it works|we work)|what we do|who we are|portfolio|case studies|careers|join (us|our team)|pricing|plans|features|benefits|industries|partners|resources|follow us|newsletter|subscribe|privacy.*|terms.*|cookie.*|menu|search|cart|my account|sign in|log in|register|related.*|recent.*|popular.*|categories|tags|share.*|leave a .*|thank you.*|\\d+.*)$",
  "i",
);

export const LOCAL_ANALYST_VERSION = "local-analyst@1.1.1";
