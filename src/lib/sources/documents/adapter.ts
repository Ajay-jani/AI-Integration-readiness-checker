import { chunkText, type EvidenceDraft } from "@/lib/sources/website/evidence";

/**
 * Source adapter for user-supplied documentation (pasted text / uploaded .txt/.md/.json/.yaml).
 * Documents are treated as CONFIDENTIAL client material: they are stored as evidence but never sent to a
 * provider that may train on inputs (enforced in llm/callStructured).
 */
export const MAX_DOCUMENT_CHARS = 200_000;

export function documentEvidence(label: string, text: string): EvidenceDraft[] {
  const safeLabel = label.replace(/[^\w .()-]/g, "").slice(0, 80) || "Document";
  const body = text.slice(0, MAX_DOCUMENT_CHARS);
  return chunkText(body.replace(/\r\n/g, "\n").replace(/[ \t]+/g, " "), 900)
    .slice(0, 120)
    .map((c, i) => ({ kind: "document_excerpt" as const, location: `${safeLabel} - part ${i + 1}`, excerpt: c }));
}
