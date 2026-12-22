"use client";

import { useEffect } from "react";

/** Admin buttons: the gold fill grows from where the pointer enters and shrinks back to where it leaves. */
export function BubbleOrigin() {
  useEffect(() => {
    const set = (e: PointerEvent) => {
      const b = (e.target as Element | null)?.closest?.<HTMLElement>(".t-btn, .t-pill");
      if (!b || b.contains(e.relatedTarget as Node | null)) return; // only when crossing the button's edge
      const r = b.getBoundingClientRect();
      b.style.setProperty("--x", `${e.clientX - r.left}px`);
      b.style.setProperty("--y", `${e.clientY - r.top}px`);
    };
    document.addEventListener("pointerover", set);
    document.addEventListener("pointerout", set);
    return () => {
      document.removeEventListener("pointerover", set);
      document.removeEventListener("pointerout", set);
    };
  }, []);
  return null;
}
