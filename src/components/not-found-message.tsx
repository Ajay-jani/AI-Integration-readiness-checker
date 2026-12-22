import { ButtonLink } from "./ui";

/** Shown for a wrong or old link: says what happened and gives one way on. */
export function NotFoundMessage() {
  return (
    <div className="mx-auto max-w-xl py-10 text-center md:py-16">
      <h1 className="h-display text-title">We can&rsquo;t find this page</h1>
      <p className="mt-3 text-secondary">The link may be incomplete, or the scan it opened has been removed. You can start a new scan at any time.</p>
      <ButtonLink href="/#scan" variant="gold" className="mt-6">
        Scan a website
      </ButtonLink>
    </div>
  );
}
