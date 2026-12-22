import "server-only";
import { finaliseAssessment, runBusiness, runDetect, runDiscover, runOpportunities, runReport, runScore } from "./stages";

/**
 * Stage order and failure policy (same for the inline runner and Inngest):
 *  - discover, detect: required - failure fails the assessment
 *  - business, opportunities, score: optional - failure/skip yields a PARTIAL assessment, never invented output
 *  - report: always attempted so deterministic findings are delivered
 */
export const REQUIRED = [runDiscover, runDetect] as const;
export const OPTIONAL = [runBusiness, runOpportunities, runScore] as const;

export async function runPipelineInline(assessmentId: string) {
  try {
    for (const stage of REQUIRED) await stage(assessmentId);
  } catch (err) {
    await finaliseAssessment(assessmentId, (err as Error).message);
    return;
  }
  for (const stage of OPTIONAL) {
    try {
      await stage(assessmentId);
    } catch (err) {
      console.error(`[pipeline] optional stage failed for ${assessmentId}:`, (err as Error).message);
    }
  }
  try {
    await runReport(assessmentId);
  } catch (err) {
    console.error(`[pipeline] report failed for ${assessmentId}:`, (err as Error).message);
  }
  await finaliseAssessment(assessmentId);
}
