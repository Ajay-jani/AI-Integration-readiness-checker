import Image from "next/image";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { SiteHeader } from "./motion";
import { NavLinks } from "./nav-links";

/** Application frame: brand header + primary navigation. Reports render inside it; print hides chrome. */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen overflow-x-clip">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2">
        Skip to content
      </a>
      <SiteHeader>
        <div className="header-bar">
          <Link href="/admin" className="flex shrink-0 items-center gap-3" aria-label="Admin — leads and scans">
            <Image src="/brand/encircle-logo.svg" alt="Encircle Technologies" width={110} height={53} priority unoptimized className="header-logo" />
            <span className="hidden border-l border-line pl-3 font-nav text-[13.5px] font-semibold leading-tight text-heading lg:block">
              AI Readiness
              <br />
              Admin
            </span>
          </Link>
          <Suspense fallback={<div className="ml-auto" />}>
            <NavLinks />
          </Suspense>
        </div>
      </SiteHeader>
      <main id="main" className="mx-auto max-w-[1240px] px-5 pb-10 pt-[124px] md:px-8 md:pb-14 md:pt-[136px] print:pt-0">
        {children}
      </main>
      <footer className="no-print border-t border-line">
        <div className="mx-auto flex max-w-[1240px] flex-col gap-1 px-5 py-6 text-[12.5px] text-muted md:flex-row md:justify-between md:px-8">
          <p>© Encircle Technologies · Adding AI to existing websites and applications — without rebuilding them.</p>
          <p>Findings are evidence-backed; uncertainty is shown, never hidden.</p>
        </div>
      </footer>
    </div>
  );
}
