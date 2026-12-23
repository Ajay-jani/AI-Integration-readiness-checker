"use client";

// Last resort, when even the page frame fails: it replaces the root layout, so it brings its own styles.
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <head>
        <title>Something went wrong</title>
        <meta name="robots" content="noindex" />
      </head>
      <body style={{ fontFamily: "system-ui, sans-serif", textAlign: "center", padding: "15vh 20px" }}>
        <h1>Something went wrong on our side</h1>
        <p>Please try again in a few minutes.</p>
        <button type="button" onClick={() => retry()} style={{ font: "inherit", padding: "12px 24px" }}>
          Try again
        </button>
      </body>
    </html>
  );
}
