"use client";

import { useEffect, useRef, useState } from "react";
import { scoreColor, scoreScale } from "@/lib/report/plain";

const DURATION = 1600;

/**
 * AI readiness score dial. On first view the number counts up from 0 and the arc grows with it; the arc and the
 * number take the colour of each step they pass (20 colours, red -> orange -> green, see scoreColor), like PageSpeed.
 * Server HTML and reduced motion show the final value and colour straight away.
 */
export function ScoreRing({ score, size = 168, label = "AI readiness score", compact = false }: { score: number; size?: number; label?: string; compact?: boolean }) {
  const final = Math.max(0, Math.min(100, Math.round(score)));
  const ref = useRef<HTMLDivElement>(null);
  const [v, setV] = useState(final);
  const [live, setLive] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || final === 0 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const run = () => {
      setV(0);
      setLive(true);
      const start = performance.now();
      const tick = () => {
        // one clock for start and now (a frame timestamp can be older than `start`, which would go below 0)
        const k = Math.min(1, Math.max(0, (performance.now() - start) / DURATION));
        setV(Math.round(final * (1 - Math.pow(1 - k, 3)))); // ease-out: fast start, gentle landing
        if (k < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };
    if (typeof IntersectionObserver === "undefined") {
      run();
      return () => cancelAnimationFrame(raf);
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        run();
      },
      { threshold: 0.3 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [final]);

  const r = 70;
  const c = 2 * Math.PI * r;
  const off = c * (1 - v / 100);
  const color = scoreColor(v);
  return (
    <div
      ref={ref}
      className={`score-ring relative shrink-0 ${live ? "is-live" : ""}`}
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${label}: ${final} out of 100 (${scoreScale(final).label})`}
    >
      <svg viewBox="0 0 160 160" width={size} height={size} aria-hidden className="-rotate-90">
        <circle cx="80" cy="80" r={r} fill="none" stroke="var(--surface-sunken)" strokeWidth="12" />
        {v > 0 && (
          <circle
            className="score-ring-arc"
            cx="80"
            cy="80"
            r={r}
            fill="none"
            stroke={color.stroke}
            strokeWidth="12"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={off}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center" aria-hidden>
        <span className="score-ring-num font-display font-extrabold leading-none tracking-[-0.04em] tabular-nums" style={{ fontSize: size * (compact ? 0.34 : 0.27), color: color.stroke }}>
          {v}
        </span>
        {/* compact (lists): the caption would not fit inside a small ring; the aria-label still says it */}
        {!compact && (
          <span className="mt-1 font-medium text-secondary" style={{ fontSize: Math.max(12, Math.round(size * 0.075)) }}>
            out of 100
          </span>
        )}
      </div>
    </div>
  );
}
