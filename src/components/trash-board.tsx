"use client";

import Link from "next/link";
import { BulkBar, PickBox, useBulk, type PickableScan } from "./bulk-scans";
import { RestoreIcon } from "./icons";

export type TrashedScan = PickableScan & { host: string; score: number | null; person: string | null; scanned: string; trashed: string; size: string };

export function TrashBoard({ scans }: { scans: TrashedScan[] }) {
  const bulk = useBulk(scans);
  return (
    <section aria-label="Scans in the trash" className="pb-24">
      {scans.length > 0 && (
        <div className="t-card overflow-hidden">
          <div className="border-b border-line px-5 py-2.5">
            <PickBox bulk={bulk} scans={scans}>
              Select all ({scans.length})
            </PickBox>
          </div>
          <ul className="divide-y divide-divider">
            {scans.map((s) => (
              <li key={s.id} className={`flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-3 ${bulk.isPicked(s.id) ? "bg-gold-wash" : ""}`}>
                <PickBox bulk={bulk} scans={[s]} label={`Select the scan of ${s.host} from ${s.scanned}`} />
                <div className="min-w-0 flex-1 basis-[220px]">
                  <Link href={`/admin/scans/${s.id}`} className="break-words text-body font-semibold text-heading underline-offset-4 hover:underline">
                    {s.host}
                  </Link>
                  <p className="text-small text-secondary">
                    Scanned {s.scanned}
                    {s.person && ` · ${s.person} left their details`}
                  </p>
                </div>
                <p className="text-small text-secondary">
                  Removed {s.trashed} · {s.size}
                </p>
                <button type="button" disabled={bulk.busy} onClick={() => bulk.run("restore", [s.id])} aria-label={`Restore the scan of ${s.host}`} className="t-btn">
                  <RestoreIcon size={16} /> Restore
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <BulkBar bulk={bulk} mode="trash" />
    </section>
  );
}
