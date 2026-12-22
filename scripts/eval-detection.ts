/**
 * Technology-detection benchmark: precision / recall over labelled cases.
 * Run: npm run eval:detect     (exit code 1 if below thresholds - use in CI)
 * Thresholds and benchmark versioning: docs/AI_EVALUATION.md
 */
import * as cheerio from "cheerio";
import { aggregateSignals, matchSignals } from "../src/lib/detect/engine";
import { RULESET_VERSION } from "../src/lib/detect/rules";
import { DETECTION_CASES } from "../tests/fixtures/detection-cases";

const MIN_PRECISION = 0.95;
const MIN_RECALL = 0.95;

let tp = 0;
let fp = 0;
let fn = 0;
const problems: string[] = [];

for (const c of DETECTION_CASES) {
  const $ = cheerio.load(c.html);
  const scriptSrcs = $("script[src]").map((_, el) => new URL($(el).attr("src")!, c.url).toString()).get();
  const urls = $("link[href], iframe[src], a[href]").map((_, el) => new URL(($(el).attr("href") ?? $(el).attr("src"))!, c.url).toString()).get();
  const meta: Record<string, string> = {};
  $("meta[name]").each((_, el) => {
    const k = $(el).attr("name")!.toLowerCase();
    meta[k] = meta[k] ? `${meta[k]} | ${$(el).attr("content")}` : ($(el).attr("content") ?? "");
  });
  const found = aggregateSignals(
    matchSignals({ url: c.url, headers: c.headers, cookieNames: c.cookies, html: c.html, scriptSrcs, urls, meta }).map((s, i) => ({ ...s, evidenceId: String(i) })),
  ).filter((f) => f.certainty === "confirmed" || f.certainty === "inferred");
  const got = new Set(found.map((f) => f.ruleId));
  const expected = new Set(c.expectPresent.map((e) => e.id));
  for (const id of expected) {
    if (got.has(id)) tp++;
    else {
      fn++;
      problems.push(`MISS  ${c.name}: ${id}`);
    }
  }
  for (const id of c.expectAbsent) {
    if (got.has(id)) {
      fp++;
      problems.push(`FALSE ${c.name}: ${id}`);
    }
  }
}

const precision = tp + fp === 0 ? 1 : tp / (tp + fp);
const recall = tp + fn === 0 ? 1 : tp / (tp + fn);
console.log(`Detection benchmark (${RULESET_VERSION}, ${DETECTION_CASES.length} cases)`);
console.log(`  true positives ${tp}, false positives ${fp}, misses ${fn}`);
console.log(`  precision ${(precision * 100).toFixed(1)}%  recall ${(recall * 100).toFixed(1)}%`);
problems.forEach((p) => console.log(`  ${p}`));
if (precision < MIN_PRECISION || recall < MIN_RECALL) {
  console.error(`Below threshold (precision >= ${MIN_PRECISION}, recall >= ${MIN_RECALL}).`);
  process.exit(1);
}
