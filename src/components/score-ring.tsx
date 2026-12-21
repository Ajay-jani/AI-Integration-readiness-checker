import type React from "react";
import { CountUp } from "./motion";

/** Integration Readiness Score dial. The arc fills on load (CSS) and the number counts up; both show the real value without JS. */
export function ScoreRing({ score, size = 168, label = "Integration Readiness Score" }: { score: number; size?: number; label?: string }) {
  const r = 70;
  const c = 2 * Math.PI * r;
  const off = c * (1 - Math.max(0, Math.min(100, score)) / 100);
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`${label}: ${score} out of 100`}>
      <svg viewBox="0 0 160 160" width={size} height={size} aria-hidden className="-rotate-90">
        <defs>
          <linearGradient id="ring-gold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#f7c14a" />
            <stop offset="1" stopColor="#f28c1e" />
          </linearGradient>
        </defs>
        <circle cx="80" cy="80" r={r} fill="none" stroke="var(--surface-sunken)" strokeWidth="12" />
        <circle
          className="score-ring-arc"
          cx="80"
          cy="80"
          r={r}
          fill="none"
          stroke="url(#ring-gold)"
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={off}
          style={{ "--ring-c": c, "--ring-off": off } as React.CSSProperties}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center" aria-hidden>
        <span className="font-display text-[44px] font-extrabold leading-none tracking-[-0.04em] text-heading tabular-nums" style={{ fontSize: size * 0.27 }}>
          <CountUp value={score} />
        </span>
        <span className="mt-1 font-medium text-secondary" style={{ fontSize: Math.max(11, Math.round(size * 0.075)) }}>out of 100</span>
      </div>
    </div>
  );
}
