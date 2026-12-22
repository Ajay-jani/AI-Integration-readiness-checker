import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { SiteHeader } from "./motion";
import { OrbitRing } from "./orbit-ring";

/** Frame for website visitors: one clear action (scan) and privacy. No menu. */
export function PublicShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen overflow-x-clip">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2">
        Skip to content
      </a>
      <SiteHeader>
        <div className="header-bar">
          <Link href="/" className="flex shrink-0 items-center" aria-label="AI Integration Readiness Checker - home">
            <Image src="/brand/encircle-logo.svg" alt="Encircle Technologies" width={110} height={53} priority unoptimized className="header-logo" />
          </Link>
          <Link href="/#scan" className="btn btn--outline btn--header ml-auto shrink-0 lg:col-start-3 lg:ml-0 lg:justify-self-end">
            Start free scan
            <OrbitRing />
          </Link>
        </div>
      </SiteHeader>
      <main id="main" className="mx-auto max-w-[1240px] px-5 pb-12 pt-[124px] md:px-8 md:pt-[136px] print:pt-0">
        {children}
      </main>
      <footer className="no-print px-5 pb-10 pt-2 text-center text-small text-secondary">
        <p>
          Made by Encircle Technologies.{" "}
          <a href="https://www.encircletechnologies.com" className="whitespace-nowrap font-semibold text-heading underline underline-offset-4 transition-colors hover:text-gold-text">
            Talk to an expert
          </a>
          <span aria-hidden className="mx-2.5 text-muted">·</span>
          <Link href="/privacy" className="underline-offset-4 transition-colors hover:text-gold-text hover:underline">
            Privacy
          </Link>
        </p>
      </footer>
    </div>
  );
}
