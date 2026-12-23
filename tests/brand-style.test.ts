import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Keeps every screen on the shared brand tokens in src/app/globals.css.
const files = readdirSync("src", { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".tsx"));
const find = (re: RegExp, skip: string[] = []) =>
  files.filter((f) => !skip.some((s) => f.endsWith(s))).flatMap((f) => (readFileSync(join("src", f), "utf8").match(re) ?? []).map((m) => `${f}: ${m}`));

const css = readFileSync("src/app/globals.css", "utf8");
const token = (name: string) => css.match(new RegExp(`--${name}: (#[0-9a-f]{6})`))![1];
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe("brand style", () => {
  it("uses the type scale, not one-off font sizes", () => expect(find(/text-\[(?:[\d.]+(?:px|rem)|clamp[^\]]*)\]/g)).toEqual([]));
  // layout.tsx: the browser theme colour cannot be a CSS variable
  it("uses colour tokens, not raw hex", () => expect(find(/#[0-9a-fA-F]{6}\b/g, ["app/layout.tsx"])).toEqual([]));
  it("keeps text readable (AA) on every light surface", () => {
    for (const text of ["text", "text-heading", "text-secondary", "text-muted", "brand-gold-line"])
      for (const bg of ["bg", "surface", "surface-warm", "surface-sunken"]) expect(contrast(token(text), token(bg)), `${text} on ${bg}`).toBeGreaterThanOrEqual(4.5);
  });
  // User decision (2026-12-23): gold words are #b87e00 at every size. That meets AA for large text only (3:1), so do not go lighter.
  it("keeps gold words at the large-text contrast or better", () => {
    for (const bg of ["bg", "surface", "surface-warm"]) expect(contrast(token("brand-gold-text"), token(bg)), `gold on ${bg}`).toBeGreaterThanOrEqual(3);
  });
});
