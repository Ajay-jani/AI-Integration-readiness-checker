"use client";

import { DownloadIcon } from "./icons";
import { OrbitRing } from "./orbit-ring";
import { buttonClass } from "./ui";

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className={buttonClass("secondary")}>
      <DownloadIcon />
      Save as PDF
      <OrbitRing />
    </button>
  );
}
