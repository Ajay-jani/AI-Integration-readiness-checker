import { AppShell } from "@/components/app-shell";
import { requireAdmin } from "@/lib/auth/admin";
import { Suspense } from "react";

/** Encircle team area: every page re-checks the admin session (proxy.ts also guards /admin). */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <AppShell>
      <Suspense fallback={<div className="h-64 animate-pulse rounded-[var(--radius-lg)] bg-surface" aria-label="Loading" />}>
        <AdminGate>{children}</AdminGate>
      </Suspense>
    </AppShell>
  );
}

async function AdminGate({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return <>{children}</>;
}
