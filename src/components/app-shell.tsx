import Image from "next/image";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { BubbleOrigin } from "./bubble-origin";
import { NavLinks } from "./nav-links";

/** Frame of the team area: one slim bar, then as much room for the work as possible. Print hides the bar. */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="tool min-h-screen">
      <BubbleOrigin />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2">
        Skip to content
      </a>
      <header className="tool-bar no-print">
        <div>
          <Link href="/admin" className="shrink-0" aria-label="All scans">
            <Image src="/brand/encircle-logo.svg" alt="Encircle Technologies" width={75} height={36} priority unoptimized className="h-9 w-auto" />
          </Link>
          <Suspense fallback={null}>
            <NavLinks />
          </Suspense>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-[1400px] px-5 pb-12 pt-6 print:pt-0">
        {children}
      </main>
    </div>
  );
}
