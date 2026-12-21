"use client";

import Lenis from "lenis";
import { useEffect } from "react";

/**
 * Page-level motion: marks <html> as motion-capable (reveal targets start hidden) and runs Lenis smooth scroll
 * (lerp 0.1, as on the reference). Skipped entirely for prefers-reduced-motion. Element-level effects live in
 * ./motion.tsx and ./orbit-ring.tsx.
 */
export function MotionRoot() {
  useEffect(() => {
    (window as unknown as { __motionReady?: boolean }).__motionReady = true;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    document.documentElement.classList.add("motion-js");
    const lenis = new Lenis({ lerp: 0.1, autoRaf: true, anchors: { offset: -110 } });
    return () => lenis.destroy();
  }, []);
  return null;
}

/**
 * Inline <head> script: hides reveal targets before first paint (no flash), and un-hides everything if the
 * client bundle hasn't started within 2.5 s, so content is never stuck invisible. Static string, no user data.
 */
export const MOTION_BOOT_SCRIPT = `(function(){var d=document.documentElement;if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;d.classList.add('motion-js');setTimeout(function(){if(!window.__motionReady)d.classList.remove('motion-js')},2500)})();`;
