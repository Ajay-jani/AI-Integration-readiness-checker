import { Card, PageHeader } from "@/components/ui";
import { NewAssessmentForm } from "./form";

export const metadata = { title: "New assessment" };
// The assessment runs in this function after the response (Vercel Hobby allows up to 300 s with fluid compute).
export const maxDuration = 300;

export default function NewAssessmentPage() {
  return (
    <>
      <PageHeader
        eyebrow="New assessment"
        title="Assess an existing website or application"
        description="The URL is the starting point, not the whole truth. Add context or documentation to make the assessment sharper — uncertain conclusions are flagged, never guessed."
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <Card className="p-6 md:p-8">
          <NewAssessmentForm />
        </Card>
        <aside className="space-y-4 text-[14px]">
          <Card as="div" className="p-5">
            <h2 className="h-section text-[16px]">What happens next</h2>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-secondary">
              <li>Polite crawl of key public pages (robots.txt respected, nothing executed).</li>
              <li>Technology verified from real signals — each with evidence and certainty.</li>
              <li>Business understanding, citation-checked against the evidence.</li>
              <li>AI opportunities from a fixed catalogue, scored by a transparent rubric.</li>
              <li>Summary and full report you can share as PDF.</li>
            </ol>
          </Card>
          <Card as="div" className="p-5">
            <h2 className="h-section text-[16px]">Data handling</h2>
            <p className="mt-2 text-secondary">
              By default everything is analysed on this server by the built-in analyst — nothing is sent to an AI service. Documentation you paste is treated as{" "}
              <strong>confidential</strong>: if an optional AI provider is configured, it is never sent to one that may train on inputs (such as a free AI tier).
            </p>
          </Card>
        </aside>
      </div>
    </>
  );
}
