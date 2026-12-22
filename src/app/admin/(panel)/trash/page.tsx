import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { TrashBoard } from "@/components/trash-board";
import { EmptyState, formatDate, ToolHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth/admin";
import { countTrashed, listAssessmentSummaries, scanSizes } from "@/lib/report/queries";

export const metadata = { title: "Trash" };

export default function TrashPage() {
  return (
    <>
      <ToolHeader title="Trash" description="Restore a scan, or delete it forever to free up space." actions={<Link href="/admin" className="t-btn">Back to scans</Link>} />
      <Suspense fallback={<div className="t-card h-48 animate-pulse" aria-label="Loading" />}>
        <Rows />
      </Suspense>
    </>
  );
}

const size = (bytes: number) => (bytes < 100_000 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1_000_000).toFixed(1)} MB`);

async function Rows() {
  await requireAdmin();
  await connection();
  const [rows, total] = await Promise.all([listAssessmentSummaries({ trashed: true }), countTrashed()]);
  const sizes = await scanSizes(rows.map((r) => r.id));
  const bytes = [...sizes.values()].reduce((a, b) => a + b, 0);
  return (
    <>
      {rows.length ? (
        <p className="mb-5 text-body text-secondary">
          <strong className="text-heading">{total}</strong> {total === 1 ? "scan" : "scans"} in the trash{total > rows.length && `, showing the last ${rows.length}`}. {total > rows.length ? "These use" : total === 1 ? "It uses" : "They use"} about <strong className="text-heading">{size(bytes)}</strong> of the database.
        </p>
      ) : (
        <EmptyState title="The trash is empty">Scans you move to the trash wait here until you restore them or delete them forever.</EmptyState>
      )}
      {/* Always rendered, so the "deleted" or "restored" message stays when the last scan leaves the trash */}
      <TrashBoard scans={rows.map((r) => ({ id: r.id, status: r.status, hasLead: Boolean(r.lead), host: r.host, score: r.readinessScore, person: r.lead?.name ?? null, scanned: formatDate(r.createdAt), trashed: r.trashedAt ? formatDate(r.trashedAt) : "", size: size(sizes.get(r.id) ?? 0) }))} />
    </>
  );
}
