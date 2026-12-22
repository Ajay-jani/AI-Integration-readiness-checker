import type { Metadata, Viewport } from "next";
import { Figtree, Inter, JetBrains_Mono } from "next/font/google";
import { MOTION_BOOT_SCRIPT, MotionRoot } from "@/components/motion-root";
import "./globals.css";

// Fonts verified from the reference site's @font-face rules (self-hosted by next/font at build time).
const inter = Inter({ variable: "--font-inter", subsets: ["latin", "latin-ext"], display: "swap" });
const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"], weight: ["500", "600"], display: "swap" });
const jetbrains = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"], weight: ["400", "500"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "AI Integration Readiness Checker · Encircle", template: "%s · AI Readiness · Encircle" },
  description: "Evidence-backed assessment of where AI can be added to an existing website or application - without rebuilding it.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#ffffff" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: the boot script adds the "motion-js" class to <html> before React hydrates.
    <html lang="en" suppressHydrationWarning className={`${inter.variable} ${figtree.variable} ${jetbrains.variable} h-full antialiased`}>
      <head>
        {/* Static boot script (no user data): prevents a flash of not-yet-revealed content. */}
        <script dangerouslySetInnerHTML={{ __html: MOTION_BOOT_SCRIPT }} />
      </head>
      <body className="min-h-full bg-bg text-ink">
        {children}
        <MotionRoot />
      </body>
    </html>
  );
}
