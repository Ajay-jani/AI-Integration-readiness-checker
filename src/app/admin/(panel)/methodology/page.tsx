import { Card, CertaintyBadge, FEASIBILITY_META, FeasibilityBadge, PageHeader, SectionTitle } from "@/components/ui";
import { CATALOGUE, CATALOGUE_VERSION } from "@/lib/intel/catalogue";
import { RULES, RULESET_VERSION } from "@/lib/detect/rules";
import { CRITERIA, RUBRIC_VERSION } from "@/lib/scoring/rubric";
import { LOCAL_ANALYST_VERSION } from "@/lib/intel/local/taxonomy";

export const metadata = { title: "Methodology" };

export default function MethodologyPage() {
  return (
    <>
      <PageHeader
        eyebrow="Transparency"
        title="How assessments are produced"
        description="Everything runs on Encircle's own built-in analyst — no paid AI service needed. Every statement must cite evidence that is checked in code, and anything uncertain is labelled, never guessed."
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6" lift reveal={0}>
          <SectionTitle eyebrow="Pipeline">Six stages</SectionTitle>
          <ol className="list-decimal space-y-2 pl-5 text-[14px] text-secondary">
            <li><strong className="text-heading">Discovery</strong> — SSRF-safe, robots-respecting crawl; nothing on the site is executed.</li>
            <li><strong className="text-heading">Technology & capabilities</strong> — {RULES.length} fingerprint rules ({RULESET_VERSION}); no AI.</li>
            <li><strong className="text-heading">Business understanding</strong> — built-in analyst ({LOCAL_ANALYST_VERSION}): weighted industry cues, structured data, service pages and recurring key phrases; every claim cites a verbatim passage.</li>
            <li><strong className="text-heading">Opportunities</strong> — bounded by a {CATALOGUE.length}-category catalogue ({CATALOGUE_VERSION}).</li>
            <li><strong className="text-heading">Scoring</strong> — fixed rubric in code ({RUBRIC_VERSION}).</li>
            <li><strong className="text-heading">Report</strong> — summary written from verified findings only; numbers come straight from the data.</li>
          </ol>
          <p className="mt-4 rounded-[var(--radius-sm)] bg-gold-wash px-3 py-2 text-[13px] text-secondary">
            <strong className="text-heading">Optional:</strong> if an AI key (Gemini or Claude) is configured, it can add richer wording for stages 3–4. The same
            citation checks apply, and the tool works fully without one.
          </p>
        </Card>
        <Card className="p-6">
          <SectionTitle eyebrow="Certainty">How sure is a finding?</SectionTitle>
          <ul className="space-y-3 text-[14px] text-secondary">
            <li><CertaintyBadge certainty="confirmed" /> A decisive signal (e.g. a platform&rsquo;s own response header) or two independent strong signals.</li>
            <li><CertaintyBadge certainty="inferred" /> One strong signal, or implied by a confirmed finding (WooCommerce ⇒ WordPress).</li>
            <li><CertaintyBadge certainty="possible" /> Weak signals only — a lead to verify, never a conclusion.</li>
          </ul>
        </Card>
        <Card className="p-6">
          <SectionTitle eyebrow="Scoring">Priority score (0–100)</SectionTitle>
          <table className="w-full text-left text-[13.5px]">
            <tbody className="divide-y divide-divider">
              {CRITERIA.map((c) => (
                <tr key={c.key}>
                  <td className="py-2 font-semibold text-heading">{c.label}</td>
                  <td className="py-2 text-secondary">{c.direction === "higher_is_better" ? "higher is better" : "lower is better"}</td>
                  <td className="py-2 text-right font-mono">{Math.round(c.weight * 100)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-[13px] text-muted">The model rates each criterion low/medium/high with a written reason; code converts ratings to points and applies evidence-based adjustments (e.g. data readiness is capped when no supporting content was observed).</p>
        </Card>
        <Card className="p-6">
          <SectionTitle eyebrow="Feasibility">Classification rules</SectionTitle>
          <ul className="space-y-3 text-[14px] text-secondary">
            {Object.keys(FEASIBILITY_META).map((k) => (
              <li key={k} className="flex flex-col gap-1">
                <FeasibilityBadge feasibility={k} />
                <span>
                  {k === "ready" && "Technical feasibility ≥ 80, data available, risk not high, effort not large, and a documented integration surface was confirmed."}
                  {k === "with_prerequisites" && "Feasible, but dependencies (data, access, platform changes) must be in place first."}
                  {k === "needs_discovery" && "Data not confirmed, or two or more uncertainty signals (thin evidence, weak grounding, unknown systems, many open questions)."}
                  {k === "not_recommended" && "Low value relative to high risk or large effort, or high privacy exposure with unconfirmed data."}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
