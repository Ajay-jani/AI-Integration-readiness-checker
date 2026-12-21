import "server-only";
import { Inngest } from "inngest";
import { finaliseAssessment, runBusiness, runDetect, runDiscover, runOpportunities, runReport, runScore } from "./stages";

/**
 * Durable execution on Vercel (free tier): each stage is its own step => its own function invocation
 * (well under the 300 s limit), retried independently, and never re-run once it has succeeded.
 */
export const inngest = new Inngest({ id: "encircle-ai-readiness" });

export const ASSESSMENT_REQUESTED = "assessment/requested";

const optional = async (fn: (id: string) => Promise<unknown>, id: string) => {
  try {
    return { status: String(await fn(id)) };
  } catch (err) {
    return { status: "failed", error: (err as Error).message.slice(0, 500) };
  }
};

export const runAssessment = inngest.createFunction(
  {
    id: "run-assessment",
    triggers: [{ event: ASSESSMENT_REQUESTED }],
    retries: 2,
    concurrency: { limit: 3 }, // protects free LLM quota and target sites
    onFailure: async ({ event, error }) => {
      const id = (event.data as { event?: { data?: { assessmentId?: string } } }).event?.data?.assessmentId;
      if (id) await finaliseAssessment(id, error.message);
    },
  },
  async ({ event, step }) => {
    const id = (event.data as { assessmentId: string }).assessmentId;
    await step.run("discover", () => runDiscover(id));
    await step.run("detect", () => runDetect(id));
    await step.run("business", () => optional(runBusiness, id));
    await step.run("opportunities", () => optional(runOpportunities, id));
    await step.run("score", () => optional(runScore, id));
    await step.run("report", () => optional(runReport, id));
    await step.run("finalise", () => finaliseAssessment(id));
    return { assessmentId: id };
  },
);

export const functions = [runAssessment];
