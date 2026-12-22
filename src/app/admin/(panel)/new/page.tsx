import { ToolHeader } from "@/components/ui";
import { NewAssessmentForm } from "./form";

export const metadata = { title: "New scan" };
// The assessment runs in this function after the response (Vercel Hobby allows up to 300 s with fluid compute).
export const maxDuration = 300;

export default function NewAssessmentPage() {
  return (
    <div className="mx-auto max-w-[720px]">
      <ToolHeader title="Scan a website" description="Only the address is needed. Anything else you know makes the ideas sharper." />
      <div className="t-card lifts-open p-5 md:p-6">
        <NewAssessmentForm />
      </div>
    </div>
  );
}
