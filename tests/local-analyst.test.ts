import { describe, expect, it } from "vitest";
import { analyseBusiness } from "@/lib/intel/local/business";
import { Citer, type LocalInput } from "@/lib/intel/local/citer";
import { discoverOpportunities } from "@/lib/intel/local/opportunities";
import { keyPhrases, passageAround, stripBrand } from "@/lib/intel/local/text";
import { BusinessProfileSchema, OpportunitiesSchema } from "@/lib/intel/schemas";
import { extractPage } from "@/lib/sources/website/extract";

const lorem = (topic: string, n = 12) => Array.from({ length: n }, (_, i) => `${topic} sentence ${i} explains how our team helps patients with modern dental care and treatments.`).join(" ");

function clinic(): LocalInput {
  const pages = [
    { id: "p1", url: "https://smiles.example.com/", pageType: "home", title: "Bright Smiles Dental Clinic | Family Dentist", text: `Book an appointment with our dentists. ${lorem("Home")}`, headings: ["Family dentist for healthy smiles", "Teeth Whitening", "Dental Implants", "Orthodontic Treatment"], navLabels: ["Home", "Teeth Whitening", "Dental Implants", "FAQ", "Book an appointment"], jsonLd: [{ types: ["Dentist"], summary: "@type: Dentist | name: Bright Smiles Dental Clinic" }], forms: [{ purpose: ["booking", "contact"], fields: [{ type: "text", name: "name", label: "Name" }, { type: "date", name: "date", label: "Date" }, { type: "textarea", name: "msg", label: "Message" }] }] },
    { id: "p2", url: "https://smiles.example.com/services/teeth-whitening", pageType: "services", title: "Teeth Whitening | Bright Smiles Dental Clinic", text: lorem("Whitening"), headings: ["Teeth Whitening"], navLabels: [], jsonLd: [], forms: [] },
    { id: "p3", url: "https://smiles.example.com/faq", pageType: "support", title: "FAQ | Bright Smiles Dental Clinic", text: `Frequently asked questions about insurance and payment plans for patients. ${lorem("FAQ")}`, headings: ["Do you accept insurance?", "How long does whitening last?"], navLabels: [], jsonLd: [], forms: [] },
    { id: "p4", url: "https://smiles.example.com/contact", pageType: "contact", title: "Contact | Bright Smiles Dental Clinic", text: lorem("Contact", 4), headings: ["Visit us"], navLabels: [], jsonLd: [], forms: [{ purpose: ["contact"], fields: [{ type: "textarea", name: "m", label: "Message" }] }] },
  ];
  return {
    host: "smiles.example.com",
    pages,
    evidence: [
      { ref: "E1", kind: "meta_tag", location: "https://smiles.example.com/ - <meta name=\"generator\">", excerpt: "generator: WordPress 6.6", pageId: "p1", confidential: false },
      { ref: "E2", kind: "text_excerpt", location: "https://smiles.example.com/ - <title> / meta description", excerpt: "Bright Smiles Dental Clinic | Family Dentist - Gentle family dentist offering whitening, implants and orthodontics.", pageId: "p1", confidential: false },
      { ref: "E3", kind: "form", location: "https://smiles.example.com/ - form #1", excerpt: "Form purpose: booking, contact. Fields: Name (text), Date (date), Message (textarea).", pageId: "p1", confidential: false },
      { ref: "E4", kind: "text_excerpt", location: "https://smiles.example.com/faq - <title> / meta description", excerpt: "FAQ | Bright Smiles Dental Clinic - Answers about insurance, payment plans and treatments.", pageId: "p3", confidential: false },
      { ref: "E5", kind: "text_excerpt", location: "https://smiles.example.com/services/teeth-whitening - <title> / meta description", excerpt: "Teeth Whitening | Bright Smiles Dental Clinic - Professional teeth whitening in one visit.", pageId: "p2", confidential: false },
      { ref: "E6", kind: "document_excerpt", location: "Client documentation", excerpt: "CONFIDENTIAL patient list", pageId: null, confidential: true },
    ],
    technologies: [{ key: "wordpress", label: "WordPress", category: "cms", certainty: "confirmed", refs: ["E1"], integration: "WordPress REST API (/wp-json), custom plugins, webhooks via plugins" }],
    capabilities: [
      { key: "lead_capture_forms", label: "Lead / enquiry forms", category: "lead_generation", certainty: "confirmed", refs: ["E3"] },
      { key: "booking", label: "Booking / scheduling", category: "customer_interaction", certainty: "confirmed", refs: ["E3"] },
      { key: "support_content", label: "Help / FAQ content", category: "support", certainty: "confirmed", refs: ["E4"] },
    ],
  };
}

describe("local analyst - business understanding", () => {
  const input = clinic();
  const citer = new Citer(input);
  const { profile, facts } = analyseBusiness(input, citer);

  it("produces a schema-valid profile", () => {
    expect(BusinessProfileSchema.safeParse(profile).success).toBe(true);
  });
  it("identifies name, industry and model from evidence", () => {
    expect(profile.businessName).toBe("Bright Smiles Dental Clinic");
    expect(profile.industry.value).toBe("Healthcare");
    expect(profile.businessModel.value).toBe("healthcare");
    expect(facts.tech.platform?.name).toBe("WordPress");
  });
  it("finds offerings from service pages and headings", () => {
    expect(profile.offerings.map((o) => o.name)).toContain("Teeth Whitening");
  });
  it("keeps a title with a hyphen out of the description, in new and older scans", () => {
    for (const dash of ["-", "\u2014"]) {
      const input = clinic();
      input.pages[0].title = "Home - Bright Smiles";
      input.evidence[1].excerpt = `Home - Bright Smiles ${dash} Gentle dentist for families.`;
      expect(analyseBusiness(input, new Citer(input)).profile.summary.text).toContain("“Gentle dentist for families”");
    }
  });
  it("counts a form repeated on every page once", () => {
    const input = clinic();
    const footer = { purpose: ["contact"], fields: [{ type: "textarea", name: "m", label: "Message" }] };
    input.pages.forEach((p) => (p.forms = [structuredClone(footer)]));
    expect(analyseBusiness(input, new Citer(input)).facts.forms.lead).toBe(1);
  });
  it("names both industries when two fit about equally, and never sells a donation page", () => {
    const input = clinic();
    const text = "Our dentist team cares for patients. Our lawyers handle litigation. ";
    input.evidence = [];
    input.pages = [{ ...input.pages[0], title: "Smith & Co", headings: ["Support Smith Institute"], navLabels: ["Support Smith Institute"], jsonLd: [], forms: [], text: text.repeat(20) }];
    const { facts, profile } = analyseBusiness(input, new Citer(input));
    expect(profile.industry.value.split(" / ").sort()).toEqual(["Healthcare", "Legal services"]);
    expect(facts.offerings).toEqual([]);
  });
  it("cites only refs that exist (or passages it created) and never confidential evidence", () => {
    const known = new Set([...input.evidence.filter((e) => !e.confidential).map((e) => e.ref), ...citer.added.map((a) => a.ref)]);
    const all = [profile.summary, profile.industry, profile.businessModel, ...profile.offerings, ...profile.customerSegments, ...profile.userJourneys, ...profile.operationalSignals].flatMap((c) => c.evidence);
    expect(all.length).toBeGreaterThan(0);
    for (const r of all) expect(known.has(r)).toBe(true);
    expect(all).not.toContain("E6");
  });
  it("new passages are verbatim text from the page", () => {
    for (const a of citer.added) {
      const page = input.pages.find((p) => p.id === a.pageId)!;
      expect(page.text).toContain(a.excerpt.replace(/^…|…$/g, "").trim().slice(0, 40));
    }
  });
});

describe("local analyst - opportunities", () => {
  const input = clinic();
  const citer = new Citer(input);
  const { profile, facts } = analyseBusiness(input, citer);
  const out = discoverOpportunities(input, facts, citer, profile.sufficiency);

  it("is schema-valid and evidence-backed", () => {
    expect(OpportunitiesSchema.safeParse(out).success).toBe(true);
    for (const o of out.opportunities) expect(o.evidence.length).toBeGreaterThan(0);
  });
  it("proposes industry-specific, relevant opportunities", () => {
    const ids = out.opportunities.map((o) => o.categoryId);
    expect(ids).toContain("assistant");
    expect(ids).toContain("workflow_automation");
    expect(out.opportunities.find((o) => o.categoryId === "assistant")!.title).toMatch(/Patient/);
  });
  it("rejects categories without evidence, with reasons", () => {
    const rejected = new Map(out.notRecommended.map((r) => [r.categoryId, r.reason]));
    expect(rejected.get("recommendations")).toMatch(/catalogue|store/i);
    expect(rejected.get("modernization")).toBeTruthy();
    expect(out.opportunities.length + out.notRecommended.length).toBe(14);
  });
  it("is deterministic", () => {
    const again = (() => {
      const c2 = new Citer(clinic());
      const a = analyseBusiness(clinic(), c2);
      return discoverOpportunities(clinic(), a.facts, c2, a.profile.sufficiency);
    })();
    expect(JSON.stringify(again)).toBe(JSON.stringify(out));
  });
  it("recommends nothing when there is no content", () => {
    const thin: LocalInput = { host: "x.example.com", pages: [{ id: "a", url: "https://x.example.com/", pageType: "home", title: "X", text: "Coming soon", headings: [], navLabels: [], jsonLd: [], forms: [] }], evidence: [], technologies: [], capabilities: [] };
    const c = new Citer(thin);
    const a = analyseBusiness(thin, c);
    expect(a.profile.sufficiency).toBe("insufficient");
    const o = discoverOpportunities(thin, a.facts, c, a.profile.sufficiency);
    expect(o.opportunities).toHaveLength(0);
    expect(o.aiIntegrationAdvisable).toBe(false);
  });
});

describe("text helpers", () => {
  it("strips brand from titles", () => {
    expect(stripBrand("Teeth Whitening | Bright Smiles", "Bright Smiles")).toBe("Teeth Whitening");
  });
  it("extracts passages around a whole word only", () => {
    expect(passageAround("We love facebook. Book a table today.", ["book"])).toContain("Book a table");
  });
  it("ranks recurring phrases", () => {
    const k = keyPhrases([
      { id: "1", fields: [{ text: "Teeth whitening and dental implants", weight: 2 }] },
      { id: "2", fields: [{ text: "Dental implants that last", weight: 1 }] },
    ]);
    expect(k[0].phrase).toBe("dental implants");
  });
});

describe("form classification precision (regression)", () => {
  it("does not tag a form as booking because of 'facebook' or 'update'", () => {
    const html = `<form action="/subscribe"><input type="email" name="email" placeholder="Get updates"><label>Follow us on facebook</label><button>Go</button></form>`;
    const x = extractPage(html, "https://shop.example.com/");
    expect(x.forms[0].purpose).not.toContain("booking");
    expect(x.forms[0].purpose).not.toContain("file_upload");
  });
  it("still tags a real booking form", () => {
    const html = `<form><label for="d">Preferred date</label><input id="d" type="date" name="date"><button>Book appointment</button></form>`;
    expect(extractPage(html, "https://clinic.example.com/").forms[0].purpose).toContain("booking");
  });
});
