import type { Certainty } from "@/lib/db/schema";
import { BOOKING_TOOLS, RULESET_VERSION } from "./rules";

/**
 * Deterministic "current capability" findings: what the site observably does today
 * (forms, search, accounts, checkout, booking, support content...). Pure function over stored rows.
 */

export interface PageRow {
  id: string;
  finalUrl: string;
  pageType: string;
  extracted: Record<string, unknown>;
}
export interface EvidenceRow {
  id: string;
  ref: string;
  pageId: string | null;
  kind: string;
  location: string;
  excerpt: string;
}
export interface TechRow {
  key: string;
  category: string;
  certainty: string;
}

export interface CapabilityFinding {
  key: string;
  label: string;
  category: string;
  certainty: Certainty;
  confidence: number;
  evidenceIds: string[];
  detail: Record<string, unknown>;
  method: string;
  limitations?: string;
}

const method = (k: string) => `rule:capability:${k}@${RULESET_VERSION}`;

export function deriveCapabilities(pages: PageRow[], ev: EvidenceRow[], tech: TechRow[]): CapabilityFinding[] {
  const out: CapabilityFinding[] = [];
  const forms = ev.filter((e) => e.kind === "form");
  const formsWith = (purpose: string) => forms.filter((f) => new RegExp(`purpose:[^.]*\\b${purpose}\\b`).test(f.excerpt));
  // Prefer the page's title evidence; fall back to any evidence from that page (identical titles are de-duplicated to the first page).
  const titleEv = (pageId: string) => ev.find((e) => e.pageId === pageId && e.location.includes("<title>")) ?? ev.find((e) => e.pageId === pageId);
  const pagesOfType = (...types: string[]) => pages.filter((p) => types.includes(p.pageType));
  const signal = (p: PageRow, k: string) => Boolean((p.extracted?.signals as Record<string, boolean> | undefined)?.[k]);
  const techConfirmed = (cat: string) => tech.filter((t) => t.category === cat && (t.certainty === "confirmed" || t.certainty === "inferred"));
  const idsOf = (rows: (EvidenceRow | undefined)[]) => [...new Set(rows.filter(Boolean).map((r) => r!.id))].slice(0, 8);

  const lead = [...formsWith("contact"), ...formsWith("quote")];
  if (lead.length) out.push({ key: "lead_capture_forms", label: "Lead / enquiry forms", category: "customer_interaction", certainty: "confirmed", confidence: 0.95, evidenceIds: idsOf(lead), detail: { count: lead.length }, method: method("lead_capture_forms") });

  const search = formsWith("search");
  const searchPages = pages.filter((p) => signal(p, "hasSearch"));
  if (search.length || searchPages.length) out.push({ key: "site_search", label: "Site search", category: "discovery", certainty: search.length ? "confirmed" : "inferred", confidence: search.length ? 0.9 : 0.7, evidenceIds: idsOf(search.length ? search : searchPages.map((p) => titleEv(p.id))), detail: {}, method: method("site_search") });

  const login = [...formsWith("login"), ...formsWith("signup")];
  const loginPages = pages.filter((p) => signal(p, "hasLogin") || p.pageType === "account");
  if (login.length || loginPages.length) out.push({ key: "customer_accounts", label: "Customer accounts / login area", category: "customer_interaction", certainty: login.length ? "confirmed" : "inferred", confidence: login.length ? 0.9 : 0.65, evidenceIds: idsOf(login.length ? login : loginPages.map((p) => titleEv(p.id))), detail: {}, method: method("customer_accounts"), limitations: "What happens behind the login is not visible publicly." });

  const commerce = techConfirmed("ecommerce");
  const cartPages = pages.filter((p) => signal(p, "hasCart"));
  if (commerce.length || cartPages.length) out.push({ key: "online_checkout", label: "Online store / checkout", category: "commerce", certainty: commerce.length ? "confirmed" : "inferred", confidence: commerce.length ? 0.9 : 0.65, evidenceIds: idsOf(cartPages.map((p) => titleEv(p.id))), detail: { platforms: commerce.map((c) => c.key) }, method: method("online_checkout") });

  const booking = formsWith("booking");
  const bookingPages = pages.filter((p) => signal(p, "hasBookingLink") || p.pageType === "booking");
  const schedTech = techConfirmed("forms_scheduling").filter((t) => BOOKING_TOOLS.has(t.key));
  if (booking.length || bookingPages.length || schedTech.length) out.push({ key: "booking", label: "Booking / scheduling", category: "customer_interaction", certainty: booking.length || schedTech.length ? "confirmed" : "inferred", confidence: booking.length || schedTech.length ? 0.85 : 0.6, evidenceIds: idsOf([...booking, ...bookingPages.map((p) => titleEv(p.id))]), detail: {}, method: method("booking") });

  const support = pagesOfType("support");
  if (support.length) out.push({ key: "support_content", label: "Self-service help / FAQ content", category: "support", certainty: "confirmed", confidence: 0.9, evidenceIds: idsOf(support.map((p) => titleEv(p.id))), detail: { pages: support.length }, method: method("support_content") });

  const docs = pagesOfType("docs");
  if (docs.length) out.push({ key: "developer_docs", label: "Documentation / developer resources", category: "integration", certainty: "confirmed", confidence: 0.85, evidenceIds: idsOf(docs.map((p) => titleEv(p.id))), detail: { pages: docs.length }, method: method("developer_docs"), limitations: "Public docs do not prove which internal APIs exist or how they can be accessed." });

  const blog = pagesOfType("blog_index", "blog_post", "case_studies");
  if (blog.length) out.push({ key: "content_library", label: "Content library (blog / resources / case studies)", category: "content", certainty: "confirmed", confidence: 0.85, evidenceIds: idsOf(blog.map((p) => titleEv(p.id))), detail: { pagesSampled: blog.length }, method: method("content_library") });

  const products = pagesOfType("products", "product_detail");
  if (products.length) out.push({ key: "product_catalog", label: "Product / service catalogue pages", category: "commerce", certainty: "confirmed", confidence: 0.85, evidenceIds: idsOf(products.map((p) => titleEv(p.id))), detail: { pagesSampled: products.length }, method: method("product_catalog") });

  const news = formsWith("newsletter");
  if (news.length) out.push({ key: "email_capture", label: "Newsletter / email capture", category: "marketing", certainty: "confirmed", confidence: 0.9, evidenceIds: idsOf(news), detail: {}, method: method("email_capture") });

  const uploads = formsWith("file_upload");
  if (uploads.length) out.push({ key: "document_intake", label: "Document / file upload intake", category: "operations", certainty: "confirmed", confidence: 0.9, evidenceIds: idsOf(uploads), detail: {}, method: method("document_intake") });

  const sd = ev.filter((e) => e.kind === "structured_data");
  if (sd.length) out.push({ key: "structured_data", label: "Structured data (schema.org)", category: "data", certainty: "confirmed", confidence: 0.95, evidenceIds: idsOf(sd), detail: { items: sd.length }, method: method("structured_data") });

  const shell = pages.filter((p) => signal(p, "clientRenderedShell"));
  if (shell.length) out.push({ key: "limited_public_evidence", label: "Content rendered by JavaScript (limited public evidence)", category: "limitation", certainty: "confirmed", confidence: 0.8, evidenceIds: idsOf(shell.map((p) => titleEv(p.id))), detail: { pages: shell.length }, method: method("limited_public_evidence"), limitations: "Pages returned little server-rendered text; the analysis may miss content that only appears after scripts run." });

  return out;
}
