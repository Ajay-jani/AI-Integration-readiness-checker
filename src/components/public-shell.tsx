import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { SiteHeader } from "./motion";
import { OrbitRing } from "./orbit-ring";

/** Frame for website visitors: one clear action (scan), two anchors and privacy. No internal navigation. */
export function PublicShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen overflow-x-clip">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2">
        Skip to content
      </a>
      <SiteHeader>
        <div className="header-bar">
          <Link href="/" className="flex shrink-0 items-center gap-3" aria-label="AI Integration Readiness Checker — home">
            <Image src="/brand/encircle-logo.svg" alt="Encircle Technologies" width={110} height={53} priority unoptimized className="header-logo" />
            <span className="hidden border-l border-line pl-3 font-nav text-[13.5px] font-semibold leading-tight text-heading lg:block">
              AI Integration
              <br />
              Readiness Checker
            </span>
          </Link>
          <nav aria-label="Primary" className="ml-auto flex min-w-0 items-center gap-1">
            {[
              { href: "/#how", label: "How it works" },
              { href: "/#what", label: "What you get" },
            ].map((l) => (
              <Link key={l.href} href={l.href} className="nav-link hidden md:inline-flex">
                <span className="nav-roll">
                  <span>{l.label}</span>
                  <span aria-hidden>{l.label}</span>
                </span>
              </Link>
            ))}
            <Link href="/#scan" className="btn btn--gold btn--sm ml-2">
              Scan my site
              <OrbitRing />
            </Link>
          </nav>
        </div>
      </SiteHeader>
      <main id="main" className="mx-auto max-w-[1240px] px-5 pb-12 pt-[124px] md:px-8 md:pt-[136px] print:pt-0">
        {children}
      </main>
      <footer className="no-print border-t border-line">
        <div className="mx-auto flex max-w-[1240px] flex-col gap-2 px-5 py-6 text-[12.5px] text-muted md:flex-row md:items-center md:justify-between md:px-8">
          <p>© Encircle Technologies · AI Integration &amp; App Modernization — add AI to the systems you already have.</p>
          <p className="flex gap-4">
            <Link href="/privacy" className="underline-offset-4 hover:underline">
              Privacy
            </Link>
            <span>Public pages only · we never log in or change anything</span>
          </p>
        </div>
      </footer>
    </div>
  );
}
