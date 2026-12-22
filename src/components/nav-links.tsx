"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "@/app/admin/login/actions";
import { HeaderMenu, MenuRow } from "./header-menu";
import { RouteIcon, UsersIcon } from "./icons";

const LINKS = [
  { href: "/admin", label: "Scans", hint: "Every website and who asked", icon: UsersIcon, match: (p: string) => p === "/admin" || p.startsWith("/admin/scans") || p.startsWith("/admin/trash") },
  { href: "/admin/methodology", label: "How it works", hint: "How we score and what the labels mean", icon: RouteIcon, match: (p: string) => p.startsWith("/admin/methodology") },
];

export function NavLinks() {
  const pathname = usePathname();
  const onNew = pathname.startsWith("/admin/new") ? "page" : undefined;
  return (
    <>
      <nav aria-label="Primary" className="hidden items-center gap-6 lg:flex">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} aria-current={l.match(pathname) ? "page" : undefined} className="tool-link">
            {l.label}
          </Link>
        ))}
      </nav>
      <div className="ml-auto flex shrink-0 items-center gap-4">
        <form action={signOut} className="hidden lg:block">
          <button type="submit" className="tool-link cursor-pointer">Sign out</button>
        </form>
        <Link href="/admin/new" aria-current={onNew} className="t-btn t-btn--gold">New scan</Link>
        <HeaderMenu>
          <nav aria-label="Menu">
            {LINKS.map((l) => (
              <MenuRow key={l.href} href={l.href} icon={<l.icon />} title={l.label} hint={l.hint} current={l.match(pathname)} />
            ))}
          </nav>
          <form action={signOut} className="mt-3">
            <button type="submit" className="t-btn w-full">Sign out</button>
          </form>
        </HeaderMenu>
      </div>
    </>
  );
}
