import type { OpportunityDraft } from "./schemas";

/** Idea types that would put a second chat window next to one the site already has. */
const CHAT_IDEAS = new Set(["assistant", "support_automation"]);
/** Not a chat window on the site itself, so an assistant next to it is not a duplicate. */
const NOT_A_WIDGET = new Set(["whatsapp-link", "generic-ai-wording"]);

export interface ExistingTool {
  key: string;
  label: string;
  refs: string[];
}

/** The chat tool the site already runs, only when the detection rules are sure or nearly sure. */
export function existingChat(tech: { key: string; label: string; category: string; certainty: string; refs: string[] }[]): ExistingTool | null {
  const rank = { ai_assistant: 0, live_chat: 1 } as Record<string, number>;
  const hit = tech
    .filter((t) => t.category in rank && (t.certainty === "confirmed" || t.certainty === "inferred") && !NOT_A_WIDGET.has(t.key))
    .sort((a, b) => rank[a.category] - rank[b.category])[0];
  return hit ? { key: hit.key, label: hit.label, refs: hit.refs } : null;
}

/**
 * The prompt asks for this too, but code makes sure of it: a chat idea builds on the chat the site already has instead of
 * adding another widget, says so, and names that tool as its first reason.
 */
export function buildOnExisting<T extends OpportunityDraft>(op: T, refs: string[], chat: ExistingTool | null): { op: T & { buildsOn?: string }; refs: string[] } {
  if (!chat || !CHAT_IDEAS.has(op.categoryId)) return { op, refs };
  const named = `${op.title} ${op.proposedCapability}`.toLowerCase().includes(chat.label.toLowerCase());
  return {
    op: {
      ...op,
      buildsOn: chat.label,
      connection: op.connection === "embed" ? "api" : op.connection,
      proposedCapability: named ? op.proposedCapability : `${op.proposedCapability.trim()} It works together with the ${chat.label} chat you already have, so visitors still see one chat.`,
      integrationPoint: op.integrationPoint.toLowerCase().includes(chat.label.toLowerCase()) ? op.integrationPoint : `${op.integrationPoint} Build on the detected ${chat.label} chat; confirm the client's plan allows it.`,
    },
    refs: [...new Set([...chat.refs.slice(0, 1), ...refs])],
  };
}
