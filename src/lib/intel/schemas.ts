import { z } from "zod";
import { CATEGORY_IDS } from "./catalogue";

/** Structured LLM outputs. Every factual claim carries evidence refs (E-numbers) that are verified in code. */

const refs = z.array(z.string().regex(/^E\d+$/)).max(8).describe("Evidence refs like E12 that directly support this claim");
const claim = z.object({ text: z.string().min(1).max(400), evidence: refs });

export const BUSINESS_MODELS = [
  "b2b_services",
  "b2c_ecommerce",
  "b2b_ecommerce",
  "saas",
  "marketplace",
  "agency",
  "local_services",
  "hospitality",
  "healthcare",
  "education",
  "nonprofit",
  "media_publishing",
  "manufacturing",
  "financial_services",
  "real_estate",
  "other",
] as const;

export const OPERATIONAL_TYPES = [
  "customer_support",
  "lead_handling",
  "content_production",
  "catalog_management",
  "order_operations",
  "scheduling",
  "document_handling",
  "data_reporting",
  "onboarding",
  "knowledge_sharing",
  "other",
] as const;

export const BusinessProfileSchema = z.object({
  businessName: z.string().max(120).nullable(),
  summary: claim.describe("One or two sentences: what the business does and for whom"),
  industry: z.object({ value: z.string().max(80), evidence: refs }),
  businessModel: z.object({ value: z.enum(BUSINESS_MODELS), explanation: z.string().max(300), evidence: refs }),
  offerings: z.array(z.object({ name: z.string().max(100), description: z.string().max(300), evidence: refs })).max(12),
  customerSegments: z.array(claim).max(6),
  userJourneys: z.array(z.object({ name: z.string().max(100), steps: z.array(z.string().max(160)).max(8), evidence: refs })).max(6),
  operationalSignals: z
    .array(z.object({ type: z.enum(OPERATIONAL_TYPES), observation: z.string().max(300), evidence: refs }))
    .max(12)
    .describe("Observable processes that may involve repetitive or data-heavy work"),
  informationGaps: z.array(z.object({ question: z.string().max(240), whyItMatters: z.string().max(240) })).max(8),
  sufficiency: z.enum(["sufficient", "partial", "insufficient"]).describe("Is the evidence enough to understand the business?"),
});
export type BusinessProfile = z.infer<typeof BusinessProfileSchema>;

const rating3 = z.enum(["low", "medium", "high"]);
const rated = <T extends z.ZodTypeAny>(r: T) => z.object({ rating: r, reason: z.string().max(300) });

export const OpportunitySchema = z.object({
  categoryId: z.enum(CATEGORY_IDS),
  title: z.string().max(120),
  businessProblem: z.string().max(500),
  currentProcess: z.string().max(400).describe("How it appears to work today, from evidence; say 'Not visible publicly' if unknown"),
  proposedCapability: z.string().max(500),
  howItWorks: z.string().max(700),
  integrationPoint: z.string().max(400).describe("Where it plugs into the EXISTING site/app (named platform surface, widget, form, API)"),
  connection: z.enum(["api", "webhook", "embed"]).describe("How it connects without a rebuild: api (platform/app API), webhook (event or form forwarding), embed (widget/script on the site)"),
  requiredData: z.array(z.string().max(160)).max(8),
  requiredIntegrations: z.array(z.string().max(160)).max(8),
  dependencies: z.array(z.string().max(200)).max(8),
  expectedBenefit: z.string().max(400),
  securityPrivacy: z.string().max(400),
  limitations: z.string().max(400),
  evidence: refs.min(1),
  assessment: z.object({
    businessValue: rated(rating3),
    dataReadiness: rated(rating3),
    integrationComplexity: rated(rating3).describe("high = harder to integrate"),
    implementationEffort: rated(z.enum(["small", "medium", "large"])),
    operationalRisk: rated(rating3),
    privacySensitivity: rated(rating3),
    runningCost: rated(rating3),
  }),
  openQuestions: z.array(z.string().max(240)).max(5),
});
export type OpportunityDraft = z.infer<typeof OpportunitySchema>;

export const OpportunitiesSchema = z.object({
  opportunities: z.array(OpportunitySchema).max(10),
  notRecommended: z
    .array(z.object({ categoryId: z.enum(CATEGORY_IDS), reason: z.string().max(300) }))
    .max(14)
    .describe("Catalogue categories considered and rejected for this business, with the reason"),
  aiIntegrationAdvisable: z.boolean().describe("False if AI integration is not advisable for this business right now"),
  overallRationale: z.string().max(600),
});
export type OpportunitiesOutput = z.infer<typeof OpportunitiesSchema>;

export const NarrativeSchema = z.object({
  executiveSummary: z.string().max(1400),
  keyMessage: z.string().max(220).describe("One sentence headline recommendation for a business owner"),
  nextSteps: z.array(z.string().max(220)).min(1).max(5),
});
export type Narrative = z.infer<typeof NarrativeSchema>;
