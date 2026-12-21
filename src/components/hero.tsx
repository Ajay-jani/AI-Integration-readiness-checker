import type React from "react";
import type { ReactNode } from "react";
import { Aura, HeroGrid, Reveal } from "./motion";

/**
 * Reference hero: masked 48px grid with a gold spotlight following the mouse and light beams along the grid
 * lines, drifting gold auras, two slow orbit rings, staggered blur-up text and pop-in step chips.
 */
/** Where the floating chips sit around the orbit on wide screens (left column, then right column). */
const CHIP_SPOTS: React.CSSProperties[] = [
  { left: "-2%", top: "14%" },
  { right: "-2%", top: "20%" },
  { left: "-5%", top: "60%" },
  { right: "-4%", top: "66%" },
  { left: "4%", top: "86%" },
  { right: "6%", top: "90%" },
];

export function Hero({ eyebrow, title, description, actions, chips }: { eyebrow: string; title: ReactNode; description: ReactNode; actions?: ReactNode; chips?: string[] }) {
  return (
    <section className="hero aura-host relative mb-14 px-1 pb-10 pt-6 text-center md:pb-24 md:pt-24">
      <HeroGrid />
      <Aura />
      <div className="hero-rings hidden md:block" aria-hidden>
        <div className="hero-halo" />
        <span style={{ width: 620, height: 620 }} />
        <span style={{ width: 900, height: 900 }} />
      </div>
      <Reveal as="p" dir="left" className="eyebrow-pill mb-6">
        {eyebrow}
      </Reveal>
      <Reveal as="h1" r={1} className="h-display mx-auto max-w-[900px] text-[38px] md:text-[60px]">
        {title}
      </Reveal>
      <Reveal as="p" r={2} className="mx-auto mt-6 max-w-[640px] text-[16.5px] leading-relaxed text-secondary md:text-[18px]">
        {description}
      </Reveal>
      {actions && (
        <Reveal r={3} className="mt-9 flex flex-wrap justify-center gap-3">
          {actions}
        </Reveal>
      )}
      {chips && chips.length > 0 && (
        <>
          {/* Desktop: chips float on the orbit around the title (decorative copy of the list below). */}
          <div className="hidden xl:block" aria-hidden>
            {chips.map((c, i) => (
              <span key={c} className="hero-chip" style={{ ...CHIP_SPOTS[i % CHIP_SPOTS.length], "--r": i } as React.CSSProperties}>
                <b>{String(i + 1).padStart(2, "0")}</b>
                {c}
              </span>
            ))}
          </div>
          <ul className="mt-10 flex flex-wrap justify-center gap-2.5 xl:sr-only" aria-label="How the checker works">
            {chips.map((c, i) => (
              <li key={c} className="pop-in rounded-full border border-line bg-surface/80 px-3.5 py-1.5 font-mono text-[12px] text-secondary shadow-card backdrop-blur" style={{ "--r": i + 4 } as React.CSSProperties}>
                <span className="mr-1.5 text-gold-text">{String(i + 1).padStart(2, "0")}</span>
                {c}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
