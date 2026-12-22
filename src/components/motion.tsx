"use client";

import type React from "react";
import { useEffect, useRef, useState, type ElementType, type ReactNode } from "react";

/*
 * Motion primitives (styles in src/app/motion.css). Each one changes only its own element, and only from an
 * effect, so it runs after that element has hydrated. That keeps streamed server HTML and React in agreement.
 */

// ---- one shared IntersectionObserver for "first time in view" ----
let io: IntersectionObserver | null = null;
const callbacks = new WeakMap<Element, () => void>();
function onceInView(el: Element, cb: () => void) {
  if (typeof IntersectionObserver === "undefined") return cb();
  io ??= new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        callbacks.get(e.target)?.();
        callbacks.delete(e.target);
        io!.unobserve(e.target);
      }
    },
    // No visible-share threshold: a card much taller than the screen could never reach it and stayed invisible.
    { threshold: 0, rootMargin: "0px 0px -10% 0px" },
  );
  callbacks.set(el, cb);
  io.observe(el);
  return () => {
    callbacks.delete(el);
    io?.unobserve(el);
  };
}

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

type RevealProps = {
  as?: ElementType;
  /** stagger index: delay = r × 0.12 s */
  r?: number;
  dir?: "up" | "left";
  className?: string;
  style?: React.CSSProperties;
  children?: ReactNode;
  id?: string;
  role?: string;
  "aria-labelledby"?: string;
  "aria-label"?: string;
};

/** Rises out of a soft blur the first time it scrolls into view (reference: .v3-js [data-v3r]). */
export function Reveal({ as: Tag = "div", r, dir = "up", className, style, children, ...rest }: RevealProps) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return onceInView(el, () => el.classList.add("is-in"));
  }, []);
  return (
    <Tag ref={ref} data-reveal={dir === "left" ? "left" : ""} className={className} style={r !== undefined ? ({ ...style, "--r": r } as React.CSSProperties) : style} {...rest}>
      {children}
    </Tag>
  );
}

/** Counts up to `value` when first visible. The real value is rendered first, so it is correct without JS. */
export function CountUp({ value, suffix = "" }: { value: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(value);
  useEffect(() => {
    const el = ref.current;
    if (!el || value === 0 || reducedMotion()) return;
    let raf = 0;
    const stop = onceInView(el, () => {
      const start = performance.now();
      const tick = (t: number) => {
        const k = Math.min(1, (t - start) / 1200);
        setShown(Math.round(value * (1 - Math.pow(1 - k, 3))));
        if (k < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    });
    return () => {
      cancelAnimationFrame(raf);
      stop?.();
    };
  }, [value]);
  return (
    <span ref={ref}>
      {shown}
      {suffix}
    </span>
  );
}

/** Score bar fill that grows to its width when first visible. */
export function BarFill({ value, className, color }: { value: number; className?: string; color?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return onceInView(el, () => el.classList.add("is-in"));
  }, []);
  return <div ref={ref} className={`bar-fill ${className ?? ""}`} style={{ "--w": `${value}%`, ...(color ? { background: color } : {}) } as React.CSSProperties} />;
}

/** Two blurred gold glows that drift only while on screen (reference: .v3-aura, paused off-screen). */
export function Aura({ opacity }: { opacity?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(([e]) => el.classList.toggle("is-view", e.isIntersecting));
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  return (
    <div ref={ref} className="aura" aria-hidden style={opacity !== undefined ? ({ "--ao": opacity } as React.CSSProperties) : undefined}>
      <span />
      <span />
    </div>
  );
}

const BEAMS: { dir: "h" | "v"; k: number; t: string; d: string }[] = [
  { dir: "h", k: -3, t: "7s", d: "0s" },
  { dir: "h", k: 2, t: "9s", d: "-3s" },
  { dir: "v", k: -6, t: "8s", d: "-1.5s" },
  { dir: "v", k: 5, t: "10s", d: "-5s" },
];

/** Hero grid with light beams and a gold spotlight that follows the mouse across the parent section. */
export function HeroGrid() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const grid = ref.current;
    const host = grid?.parentElement;
    if (!grid || !host || reducedMotion()) return;
    let raf = 0;
    let last: PointerEvent | null = null;
    const move = (ev: PointerEvent) => {
      if (ev.pointerType !== "mouse") return;
      last = ev;
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const r = grid.getBoundingClientRect();
        grid.style.setProperty("--gx", `${last!.clientX - r.left}px`);
        grid.style.setProperty("--gy", `${last!.clientY - r.top}px`);
        grid.classList.add("is-pointer");
      });
    };
    const leave = () => grid.classList.remove("is-pointer");
    host.addEventListener("pointermove", move, { passive: true });
    host.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(raf);
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerleave", leave);
    };
  }, []);
  return (
    <div ref={ref} className="hero-grid" aria-hidden>
      {BEAMS.map((b, i) => (
        <i key={i} className={b.dir === "h" ? "is-h" : "is-v"} style={{ "--k": b.k, "--t": b.t, "--d": b.d } as React.CSSProperties} />
      ))}
    </div>
  );
}

/** Fixed glass header; becomes a solid, shorter pill after 20px of scroll (reference: .header-bar.is-scrolled). */
export function SiteHeader({ children }: { children: ReactNode }) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 20);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <header className="site-header no-print" data-scrolled={scrolled ? "true" : "false"}>
      {children}
    </header>
  );
}
