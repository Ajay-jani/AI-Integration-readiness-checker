"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "@/app/admin/login/actions";
import { OrbitRing } from "./orbit-ring";

const LINKS = [
  { href: "/admin", label: "Leads & scans", match: (p: string) => p === "/admin" || p.startsWith("/admin/scans") },
  { href: "/admin/methodology", label: "How it works", match: (p: string) => p.startsWith("/admin/methodology") },
];

export function NavLinks() {
  const pathname = usePathname();
  return (
    <nav aria-label="Primary" className="ml-auto flex min-w-0 items-center gap-1 overflow-x-auto py-1">
      {LINKS.map((l) => {
        const active = l.match(pathname);
        return (
          <Link key={l.href} href={l.href} aria-current={active ? "page" : undefined} className="nav-link">
            {/* Text roll: the label slides up and an identical copy slides in from below (reference nav). */}
            <span className="nav-roll">
              <span>{l.label}</span>
              <span aria-hidden>{l.label}</span>
            </span>
          </Link>
        );
      })}
      <Link href="/admin/new" aria-current={pathname.startsWith("/admin/new") ? "page" : undefined} className="btn btn--gold btn--sm ml-2 hidden sm:inline-flex">
        New scan
        <OrbitRing />
      </Link>
      <Link href="/admin/new" className="nav-link sm:hidden">
        Scan
      </Link>
      <form action={signOut}>
        <button type="submit" className="nav-link">
          <span className="nav-roll">
            <span>Sign out</span>
            <span aria-hidden>Sign out</span>
          </span>
        </button>
      </form>
    </nav>
  );
}
