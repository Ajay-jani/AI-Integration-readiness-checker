import { describe, expect, it } from "vitest";
import { groupSources, ideaTicket, plainReasons, ratingWord, type SavedSource } from "@/lib/report/brief";
import { cleanText } from "@/lib/report/public-names";

const src = (n: number, kind: string, excerpt: string, path = `/p${n}`, confidential = false): SavedSource => ({ ref: `E${n}`, kind, excerpt, location: `https://shop.example${path}`, confidential });

describe("scan workspace: sources", () => {
  it("merges the same fact seen on many pages, and keeps every ref and page", () => {
    const [g, ...rest] = groupSources([src(1, "http_header", "server: Vercel"), src(2, "http_header", "server: Vercel"), src(3, "http_header", "server:  Vercel")], new Map([["E3", ["Vercel"]]]));
    expect(rest).toEqual([]);
    expect(g.refs).toEqual(["E1", "E2", "E3"]);
    expect(g.pages.map((p) => p.name)).toEqual(["P1 page", "P2 page", "P3 page"]);
    expect(g.uses).toEqual(["Vercel"]);
  });
  it("treats an id that is new for every request as one fact, but different values as different facts", () => {
    expect(groupSources([src(1, "http_header", "x-vercel-id: bom1::a"), src(2, "http_header", "x-vercel-id: bom1::b")], new Map())).toHaveLength(1);
    expect(groupSources([src(1, "http_header", "x-powered-by: Next.js"), src(2, "http_header", "x-powered-by: PHP")], new Map())).toHaveLength(2);
    expect(groupSources([src(1, "form", "same"), src(2, "text_excerpt", "same")], new Map())).toHaveLength(2);
  });
  it("never passes on confidential text or its location, and never merges it", () => {
    const out = groupSources([src(1, "document_excerpt", "secret plan", "/a", true), src(2, "document_excerpt", "secret plan", "/b", true)], new Map());
    expect(out).toHaveLength(2);
    expect(JSON.stringify(out)).not.toMatch(/secret plan|shop\.example/);
  });
});

describe("scan workspace: wording", () => {
  it("turns long dashes into a normal hyphen", () => {
    expect(cleanText({ a: "Replies fast \u2014 day and night", b: "wait\u2014now" })).toEqual({ a: "Replies fast - day and night", b: "wait - now" });
  });
  it("takes source codes out of sentences and keeps lists of codes, dates and ordinary brackets", () => {
    const at = new Date();
    const v = cleanText({ text: "Staff read every message (E1, E5 and E18). Ask (first) [E2].", evidence: ["E1"], at, n: null });
    expect(v).toEqual({ text: "Staff read every message. Ask (first).", evidence: ["E1"], at, n: null });
  });
  it("says three technical reasons with one meaning only once", () => {
    const r = plainReasons(["Technical feasibility below the 'ready' threshold (80).", "Integration surface must be confirmed.", "Integration point depends on systems not visible publicly.", "4 open questions must be answered first."]);
    expect(r).toEqual(["We still have to check how it connects to the client's website or systems.", "4 questions need an answer first."]);
    expect(plainReasons(["A new reason."])).toEqual(["A new reason."]); // nothing is lost when the rubric changes
  });
  it("knows whether a rating helps or hurts", () => {
    expect(ratingWord("implementationEffort", "small")).toEqual({ word: "Small", tone: "good" });
    expect(ratingWord("operationalRisk", "high")).toEqual({ word: "High", tone: "bad" });
    expect(ratingWord("operationalRisk", undefined).tone).toBe("none");
  });
  it("writes a ticket with checklists and leaves out empty parts", () => {
    const t = ideaTicket("https://shop.example", { title: "Sort enquiries", status: "Prepare first", why: ["Because."], proposedCapability: "P", howItWorks: "H", integrationPoint: "I", currentProcess: "C", requiredData: [], requiredIntegrations: ["Form webhook"], dependencies: ["Access to the form"], openQuestions: [], securityPrivacy: "S", limitations: "L" });
    expect(t).toContain("- [ ] Access to the form");
    expect(t).not.toMatch(/Data it needs|Ask the client|undefined/);
  });
});
