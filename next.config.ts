import type { NextConfig } from "next";

// Security headers. The app renders untrusted website text (always as escaped text), so a strict CSP is a second line of defence.
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'" + (process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""),
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Native/binary-backed packages stay out of the bundler: PGlite (WASM), Playwright (browser driver), Nodemailer.
  serverExternalPackages: ["@electric-sql/pglite", "playwright-core", "nodemailer", "pdf-lib"],
  // The DB client reads the SQL migrations from ./drizzle at runtime (path built from process.cwd(), so the file
  // tracer can't see it). Without this, Vercel functions ship without them and every DB call fails with
  // "Can't find meta/_journal.json file". '/*' and '/**/*' cover top-level and nested routes.
  outputFileTracingIncludes: {
    "/*": ["./drizzle/**/*"],
    "/**/*": ["./drizzle/**/*"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // The full report became part of the scan page. A redirect here (not in a page) lets the browser keep #E12.
  async redirects() {
    return [{ source: "/admin/scans/:id/report", destination: "/admin/scans/:id", permanent: false }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
