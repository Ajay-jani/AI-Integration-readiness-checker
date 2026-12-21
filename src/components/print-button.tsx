"use client";

import { OrbitRing } from "./orbit-ring";
import { buttonClass } from "./ui";

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className={buttonClass("secondary")}>
      Save as PDF
      <OrbitRing />
    </button>
  );
}
