/** Public form options (plan §1, both optional) and how the visitor's objective steers recommendations. */
export const OBJECTIVES = {
  product_discovery: { label: "Better product discovery", categories: ["recommendations", "search", "personalization", "assistant", "generative_content"] },
  customer_support: { label: "Faster customer support", categories: ["support_automation", "assistant", "agent"] },
  smarter_search: { label: "Smarter search", categories: ["search", "assistant"] },
  operations: { label: "Internal & operations efficiency", categories: ["workflow_automation", "document_processing", "reporting", "operational_intelligence", "extraction_classification", "agent", "predictive_analytics"] },
} as const;
export type ObjectiveId = keyof typeof OBJECTIVES;
export const OBJECTIVE_IDS = Object.keys(OBJECTIVES) as ObjectiveId[];

export const BUSINESS_TYPES = [
  "Online store / ecommerce",
  "SaaS / software product",
  "Agency / professional services",
  "Hospitality / travel",
  "Healthcare / clinic",
  "Education",
  "Real estate",
  "Manufacturing / B2B supplier",
  "Other",
] as const;

export function objectiveMatches(objective: string | null | undefined, categoryId: string): boolean {
  if (!objective || !(objective in OBJECTIVES)) return false;
  return (OBJECTIVES[objective as ObjectiveId].categories as readonly string[]).includes(categoryId);
}
