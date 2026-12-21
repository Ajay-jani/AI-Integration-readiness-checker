"use client";

import { useEffect, useRef, useState } from "react";

/** Pill outline path (1px inset so the stroke isn't clipped). pathLength=100 lets dash values act as percentages. */
function pillPath(w: number, h: number) {
  const x0 = 1;
  const y0 = 1;
  const x1 = w - 1;
  const y1 = h - 1;
  const r = Math.max(0, (y1 - y0) / 2);
  return `M ${x0 + r} ${y0} H ${x1 - r} A ${r} ${r} 0 0 1 ${x1 - r} ${y1} H ${x0 + r} A ${r} ${r} 0 0 1 ${x0 + r} ${y0} Z`;
}

/**
 * The reference's button "orbit": a faint track plus a comet (tail, body, head) running around the pill;
 * a second comet joins on hover. Sizes itself to its parent button with a ResizeObserver.
 */
export function OrbitRing() {
  const ref = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    const parent = ref.current?.parentElement;
    if (!parent) return;
    const measure = () => setSize({ w: parent.offsetWidth, h: parent.offsetHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(parent);
    // The bubble fill grows from where the pointer enters and shrinks back to where it leaves.
    const origin = (ev: PointerEvent) => {
      const r = parent.getBoundingClientRect();
      parent.style.setProperty("--x", `${ev.clientX - r.left}px`);
      parent.style.setProperty("--y", `${ev.clientY - r.top}px`);
    };
    parent.addEventListener("pointerenter", origin);
    parent.addEventListener("pointerleave", origin);
    return () => {
      ro.disconnect();
      parent.removeEventListener("pointerenter", origin);
      parent.removeEventListener("pointerleave", origin);
    };
  }, []);

  const d = size && size.w > 0 ? pillPath(size.w, size.h) : "";
  const comet = (twin: boolean) => (
    <g className={twin ? "btn-orbit__comet btn-orbit__comet--twin" : "btn-orbit__comet"}>
      <path className="btn-orbit__tail" d={d} pathLength={100} />
      <path className="btn-orbit__body" d={d} pathLength={100} />
      <path className="btn-orbit__head" d={d} pathLength={100} />
    </g>
  );
  return (
    <svg ref={ref} className="btn-orbit" aria-hidden focusable="false" viewBox={size ? `0 0 ${size.w} ${size.h}` : undefined} preserveAspectRatio="none">
      {d && (
        <>
          <path className="btn-orbit__track" d={d} pathLength={100} />
          {comet(false)}
          {comet(true)}
        </>
      )}
    </svg>
  );
}
