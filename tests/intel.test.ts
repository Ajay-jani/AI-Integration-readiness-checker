import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { emptyStats, groundClaim, lexicalSupport, unsupportedRate } from "@/lib/intel/grounding";
import { callStructured, InvalidModelOutputError, PolicyBlockedError, TransientProviderError, type LlmProvider } from "@/lib/llm";
import { rankOpportunities, scoreOpportunity, type ScoringContext } from "@/lib/scoring/rubric";
import type { OpportunityDraft } from "@/lib/intel/schemas";
import { OpportunitiesSchema } from "@/lib/intel/schemas";
import { toGeminiSchema } from "@/lib/llm/gemini";
import { deterministicNarrative, unknownNumbers } from "@/lib/pipeline/stages";

describe("citation grounding", () => {
  const ev = new Map([
    ["E1", "We repair commercial refrigeration units across Gujarat with 24/7 emergency service."],
    ["E2", "Request a quote: name, email, message."],
  ]);

  it("keeps supported claims and strips invented refs", () => {
    const s = emptyStats();
    const g = groundClaim({}, "Commercial refrigeration repair with emergency service", ["E1", "E99"], ev, s);
    expect(g?.validRefs).toEqual(["E1"]);
    expect(g?.weak).toBe(false);
    expect(s.invalidRefs).toBe(1);
  });

  it("drops claims whose refs are all invented", () => {
    const s = emptyStats();
    expect(groundClaim({}, "They sell yachts", ["E42"], ev, s)).toBeNull();
    expect(s.droppedUncited).toBe(1);
    expect(unsupportedRate(s)).toBe(1);
  });

  it("flags claims with little lexical overlap as weak", () => {
    const s = emptyStats();
    const g = groundClaim({}, "Operates a fleet of electric delivery drones", ["E2"], ev, s);
    expect(g?.weak).toBe(true);
    expect(lexicalSupport("refrigeration repair", [ev.get("E1")!])).toBeGreaterThan(0.9);
  });
});

const baseOp: OpportunityDraft = {
  categoryId: "workflow_automation",
  title: "AI triage of quote requests",
  businessProblem: "Quote requests arrive through a generic form",
  currentProcess: "Form submissions emailed to staff",
  proposedCapability: "Classify and route enquiries",
  connection: "webhook",
  howItWorks: "Webhook from the form to a classifier, then CRM",
  integrationPoint: "Contact Form 7 webhook on WordPress",
  requiredData: ["Historical enquiries"],
  requiredIntegrations: ["WordPress REST API"],
  dependencies: [],
  expectedBenefit: "Faster responses",
  securityPrivacy: "Personal data in enquiries",
  limitations: "Needs review",
  evidence: ["E1", "E2"],
  assessment: {
    businessValue: { rating: "high", reason: "r" },
    dataReadiness: { rating: "medium", reason: "r" },
    integrationComplexity: { rating: "low", reason: "r" },
    implementationEffort: { rating: "small", reason: "r" },
    operationalRisk: { rating: "low", reason: "r" },
    privacySensitivity: { rating: "medium", reason: "r" },
    runningCost: { rating: "low", reason: "r" },
  },
  openQuestions: [],
};
const ctx: ScoringContext = { hasKnownIntegrationSurface: true, clientRenderedShell: false, validEvidenceCount: 2, weaklyGrounded: false, contentPages: 12, hasSupportContent: true };

describe("scoring rubric", () => {
  it("is deterministic and explains every criterion", () => {
    const a = scoreOpportunity(baseOp, ctx);
    expect(scoreOpportunity(baseOp, ctx)).toEqual(a);
    expect(Object.keys(a.criteria)).toHaveLength(8);
    expect(a.priorityScore).toBeGreaterThan(70);
    expect(a.feasibility).toBe("ready");
  });

  it("does not call something ready without a confirmed integration surface", () => {
    const r = scoreOpportunity(baseOp, { ...ctx, hasKnownIntegrationSurface: false });
    expect(r.feasibility).not.toBe("ready");
    expect(r.criteria.integrationComplexity.adjustments.join(" ")).toMatch(/Raised/);
  });

  it("routes unconfirmed data to discovery", () => {
    const r = scoreOpportunity({ ...baseOp, assessment: { ...baseOp.assessment, dataReadiness: { rating: "low", reason: "unknown" } } }, ctx);
    expect(r.feasibility).toBe("needs_discovery");
  });

  it("marks low value + high risk as not recommended", () => {
    const r = scoreOpportunity({ ...baseOp, assessment: { ...baseOp.assessment, businessValue: { rating: "low", reason: "" }, operationalRisk: { rating: "high", reason: "" } } }, ctx);
    expect(r.feasibility).toBe("not_recommended");
  });

  it("penalises thin evidence", () => {
    const r = scoreOpportunity(baseOp, { ...ctx, validEvidenceCount: 1 });
    expect(r.criteria.businessValue.rating).toBe("medium");
  });

  it("ranks by feasibility class before score", () => {
    const ranked = rankOpportunities([
      { title: "b", feasibility: "needs_discovery" as const, priorityScore: 95 },
      { title: "a", feasibility: "ready" as const, priorityScore: 60 },
    ]);
    expect(ranked[0].title).toBe("a");
  });
});

function mockProvider(impl: LlmProvider["generateStructured"], trainsOnInputs = false): LlmProvider {
  return { id: "mock", model: "mock-1", trainsOnInputs, generateStructured: impl };
}
const req = { promptId: "t", promptVersion: "t@1", system: "s", user: "u", schema: z.object({ ok: z.boolean() }) };

describe("LLM call policy", () => {
  it("blocks confidential input to a provider that trains on inputs", async () => {
    const log = vi.fn();
    const p = mockProvider(async () => ({ data: { ok: true } as never }), true);
    await expect(callStructured(p, req, { containsConfidential: true, timeoutMs: 1000, log })).rejects.toBeInstanceOf(PolicyBlockedError);
    expect(log).toHaveBeenCalledWith(expect.objectContaining({ status: "policy_blocked" }));
  });

  it("retries invalid output with validation feedback", async () => {
    const seen: string[] = [];
    let n = 0;
    const p = mockProvider(async (r) => {
      seen.push(r.user);
      if (n++ === 0) throw new InvalidModelOutputError("ok: expected boolean");
      return { data: { ok: true } as never };
    });
    const res = await callStructured(p, req, { containsConfidential: false, timeoutMs: 1000, log: () => {} });
    expect(res.data).toEqual({ ok: true });
    expect(seen[1]).toContain("previous output was rejected");
  });

  it("backs off on transient errors and gives up after max attempts", async () => {
    const sleep = vi.fn(async () => {});
    const p = mockProvider(async () => {
      throw new TransientProviderError("429", 10);
    });
    await expect(callStructured(p, req, { containsConfidential: false, timeoutMs: 1000, log: () => {}, sleep, maxAttempts: 3 })).rejects.toBeInstanceOf(TransientProviderError);
    expect(sleep).toHaveBeenCalledTimes(2);
  });
});

describe("Gemini schema adapter", () => {
  it("strips unsupported keywords but keeps structure", () => {
    const s = toGeminiSchema(z.toJSONSchema(OpportunitiesSchema));
    const json = JSON.stringify(s);
    expect(json).not.toContain('"pattern"');
    expect(json).not.toContain('"maxLength"');
    expect(json).toContain('"enum"');
    expect(json).toContain('"required"');
  });
});

describe("report narrative guards", () => {
  it("detects numbers that are not in the source data", () => {
    expect(unknownNumbers("We found 3 opportunities and 40% savings", JSON.stringify({ count: 3 }))).toEqual(["40%"]);
  });
  it("writes an honest deterministic summary when no opportunities exist", () => {
    const n = deterministicNarrative({ site: "x.com", businessName: null, businessSummary: null, businessUnderstanding: "not_available", pagesAnalysed: 4, confirmedTechnologies: [], capabilities: [], opportunities: [], openQuestions: [] });
    expect(n.executiveSummary).toMatch(/did not run/);
  });
});
