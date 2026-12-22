/**
 * CLI: run a full assessment synchronously (local dev, debugging, evaluation runs).
 *   npm run assess -- https://example.com [maxPages]
 * Uses the same pipeline code as the app. Requires the react-server condition (see package.json script).
 */
import { createAssessment } from "../src/lib/pipeline/service";
import { runPipelineInline } from "../src/lib/pipeline/runner";
import { getAssessmentView } from "../src/lib/report/queries";

async function main() {
  const [url, pages] = process.argv.slice(2);
  if (!url) throw new Error("Usage: npm run assess -- <url> [maxPages]");
  const started = Date.now();
  const id = await createAssessment({ url, maxPages: pages ? Number(pages) : 10 }, { dispatch: false });
  console.log(`assessment ${id} - running…`);
  await runPipelineInline(id);
  const v = (await getAssessmentView(id))!;
  console.log(`status: ${v.assessment.status} in ${((Date.now() - started) / 1000).toFixed(1)}s`);
  for (const s of v.stages) console.log(`  ${s.stage.padEnd(14)} ${s.status.padEnd(10)} ${s.message ?? ""}`);
  console.log(`pages ${v.pages.length} · evidence ${v.evidence.length}`);
  console.log("technologies:");
  for (const t of v.technologies) console.log(`  ${t.certainty.padEnd(10)} ${t.label} [${t.refs.slice(0, 3).join(",")}]`);
  console.log("capabilities:", v.capabilities.map((c) => c.label).join("; ") || "none");
  const prof = v.profile?.data as { businessName?: string; summary?: { text: string }; industry?: { value: string }; businessModel?: { value: string; explanation: string }; offerings?: { name: string }[]; customerSegments?: { text: string }[] } | undefined;
  if (prof) {
    console.log(`business: ${prof.businessName} · ${prof.industry?.value} · ${prof.businessModel?.value} - ${prof.businessModel?.explanation}`);
    console.log(`summary: ${prof.summary?.text}`);
    console.log(`offerings: ${(prof.offerings ?? []).map((o) => o.name).join("; ")}`);
    console.log(`segments: ${(prof.customerSegments ?? []).map((s) => s.text).join(" | ")}`);
  }
  console.log("opportunities:");
  for (const o of v.opportunities) console.log(`  ${o.rank}. ${o.title} - ${o.feasibility}, ${o.priorityScore} [${o.evidenceRefs.join(",")}]`);
  console.log("rejected:", v.notRecommended.map((n) => n.categoryId).join(", "));
  console.log(`open in admin: http://localhost:3000/admin/scans/${id}   (visitor view: /scan/${id})`);
  process.exit(0);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
