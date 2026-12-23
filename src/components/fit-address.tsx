import type { CSSProperties } from "react";

/** Rough width of the text in em for the heavy title font; slightly generous, so the address never touches the edge. */
export function widthInEm(text: string): number {
  let em = 0;
  for (const c of text.toLowerCase()) em += /[mw]/.test(c) ? 0.95 : /[iljtfr.\-1]/.test(c) ? 0.42 : 0.63;
  return Math.round(em * 100) / 100;
}

/**
 * A website address in a title, always inside its wrapper: the longer it is, the smaller it gets (see .fit-address).
 * Only an extremely long one, which would become too small to read, goes over more than one line.
 */
export function FitAddress({ text, large }: { text: string; large?: boolean }) {
  return (
    <span className={`fit-address${large ? " fit-address--large" : ""}`} style={{ "--em": widthInEm(text) } as CSSProperties}>
      <span>{text}</span>
    </span>
  );
}
