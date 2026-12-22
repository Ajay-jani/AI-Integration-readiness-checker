import { ChevronIcon } from "@/components/icons";
import { BarFill, Reveal } from "@/components/motion";
import { Card, CertaintyBadge, FEASIBILITY_META, FeasibilityBadge, PageHeader, SectionTitle } from "@/components/ui";
import { CATALOGUE, CATALOGUE_VERSION } from "@/lib/intel/catalogue";
import { RULES, RULESET_VERSION } from "@/lib/detect/rules";
import { CRITERIA, RUBRIC_VERSION } from "@/lib/scoring/rubric";
import { LOCAL_ANALYST_VERSION } from "@/lib/intel/local/taxonomy";

export const metadata = { title: "How it works" };

const STEPS: [string, string][] = [
  ["We read the public pages", "The same pages any visitor can open. We never log in, and we skip pages the site asks tools not to read."],
  ["We spot the technology", `${RULES.length} fixed checks look for signs of known tools, such as WordPress or Shopify. AI is not used here.`],
  ["We learn about the business", "What it offers and who it serves, using the site's own words. Every statement links to where we read it."],
  ["We pick AI ideas that fit", `Ideas come only from our list of ${CATALOGUE.length} proven types. An idea without proof from the site is dropped.`],
  ["We score each idea", "Fixed rules turn low, medium and high ratings into points. AI never chooses the final number."],
  ["We write the report", "Only checked findings go in. Anything we could not confirm is listed as a question for the client."],
];
const SURE: [string, number, string][] = [
  ["confirmed", 3, "Clear proof, such as the platform naming itself, or two strong signs that agree."],
  ["inferred", 2, "One strong sign, or it follows from something confirmed. A WooCommerce shop always runs on WordPress."],
  ["possible", 1, "Weak signs only. Ask the client before relying on it."],
];
const READY: Record<string, string> = {
  ready: "Easy to connect, the information it needs is there, the risk is not high and the work is not large.",
  with_prerequisites: "It can be done, but something must be in place first, such as access or tidied-up content.",
  needs_discovery: "We are missing facts. Talk to the client before promising anything.",
  not_recommended: "Too little value for the risk or work, or too much private data involved.",
};

export default function HowItWorksPage() {
  const top = Math.max(...CRITERIA.map((c) => c.weight));
  return (
    <>
      <PageHeader eyebrow="Behind the report" title="How it works" description="From a web address to a report in six steps. Every statement is backed by something we saw on the site. If we are not sure, we say so." />
      <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        <Card className="p-6 md:p-8 lg:row-span-2" reveal={0}>
          <SectionTitle eyebrow="The journey">Six steps</SectionTitle>
          <div className="relative">
            <span aria-hidden className="flow-line" />
            <ol className="space-y-6">
              {STEPS.map(([title, text], i) => (
                <Reveal as="li" key={title} r={i} className="relative flex gap-5">
                  <span aria-hidden className="grid h-14 w-14 shrink-0 place-items-center rounded-[var(--radius-card)] border border-gold bg-gold-soft text-card font-extrabold text-brand-ink">
                    {i + 1}
                  </span>
                  <div>
                    <h3 className="text-lead font-bold text-heading">{title}</h3>
                    <p className="mt-1 text-body leading-relaxed text-secondary">{text}</p>
                  </div>
                </Reveal>
              ))}
            </ol>
          </div>
          <p className="mt-7 rounded-[var(--radius-md)] bg-gold-wash px-4 py-3 text-body text-ink">
            <strong>Is AI needed?</strong> No. The tool works without it. When an AI service is connected it can help with the wording and the ideas, and its claims go through the same proof checks.
          </p>
        </Card>

        <Card className="p-6 md:p-8" reveal={1}>
          <SectionTitle eyebrow="Trust">How sure are we?</SectionTitle>
          <ul className="space-y-5">
            {SURE.map(([k, n, text]) => (
              <li key={k}>
                <div className="flex items-center gap-3">
                  <CertaintyBadge certainty={k} />
                  <span aria-hidden className="flex flex-1 gap-1.5">
                    {[1, 2, 3].map((b) => (
                      <i key={b} className={`h-2 flex-1 rounded-full ${b <= n ? "bg-gold" : "bg-surface-sunken"}`} />
                    ))}
                  </span>
                </div>
                <p className="mt-2 text-body leading-relaxed text-secondary">{text}</p>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="p-6 md:p-8" reveal={2}>
          <SectionTitle eyebrow="Labels">What the label on an idea means</SectionTitle>
          <ul className="space-y-5">
            {Object.keys(FEASIBILITY_META).map((k) => (
              <li key={k}>
                <FeasibilityBadge feasibility={k} />
                <p className="mt-2 text-body leading-relaxed text-secondary">{READY[k]}</p>
              </li>
            ))}
          </ul>
        </Card>
      </div>

        <Card className="mt-6 p-6 md:p-8" reveal={2}>
          <SectionTitle eyebrow="Priority" description="What counts most when we decide which idea comes first.">
            How ideas are ranked
          </SectionTitle>
          <ul className="grid gap-x-12 gap-y-5 md:grid-cols-2">
            {[...CRITERIA].sort((a, b) => b.weight - a.weight).map((c) => (
              <li key={c.key}>
                <div className="flex items-baseline justify-between gap-3 text-body">
                  <span className="font-semibold text-heading">{c.label}</span>
                  <span className="font-bold tabular-nums text-heading">{Math.round(c.weight * 100)}%</span>
                </div>
                <div aria-hidden className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-sunken">
                  <BarFill value={(c.weight / top) * 100} className="h-full rounded-full" color="var(--brand-gold)" />
                </div>
                <p className="mt-1 text-small text-secondary">{c.direction === "higher_is_better" ? "More is better" : "Less is better"}</p>
              </li>
            ))}
          </ul>
        </Card>

      <details className="fold ec-card mt-8 px-5 py-4 text-small text-secondary">
        <summary className="flex items-center gap-2 font-semibold text-heading">
          <ChevronIcon size={16} className="chev text-gold-hover" />
          Exact rules and versions (for developers)
        </summary>
        <ul className="mt-3 list-disc space-y-1.5 pl-6">
          <li>Ready now requires: technical feasibility of 80 or more, data available, risk not high, effort not large, and a confirmed, documented way to connect.</li>
          <li>Needs a closer look: data not confirmed, or two or more signs of uncertainty.</li>
          <li>Ratings become points in code, with evidence-based limits. For example, data readiness is capped when no supporting content was seen.</li>
          <li>
            Versions: {RULESET_VERSION}, {LOCAL_ANALYST_VERSION}, {CATALOGUE_VERSION}, {RUBRIC_VERSION}
          </li>
        </ul>
      </details>
    </>
  );
}
