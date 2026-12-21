export const metadata = { title: "Privacy notice — AI Integration Readiness Checker" };

// Plain-language notice for the public tool. Encircle should have it reviewed before launch (see docs/KNOWN_LIMITATIONS.md).
export default function PrivacyPage() {
  return (
    <article className="mx-auto max-w-2xl space-y-5 text-[15.5px] leading-relaxed text-ink">
      <p className="eyebrow">Privacy notice</p>
      <h1 className="h-display text-[34px]">How the AI Integration Readiness Checker uses your information</h1>
      <h2 className="h-section pt-2 text-[20px]">What we scan</h2>
      <p>Only publicly available pages of the website address you enter: robots.txt, the sitemap and a small number of key pages. We never log in, look behind a login, read back-end systems, code or databases, submit forms, or reach private or internal network addresses. We follow the site&rsquo;s robots.txt rules.</p>
      <h2 className="h-section pt-2 text-[20px]">What we store</h2>
      <ul className="list-disc space-y-1.5 pl-5">
        <li>The scan: the address, the public text we read as evidence, the detected signals, the score and the recommendations.</li>
        <li>If you choose to share them: your name, email address, the consent wording you agreed to and when.</li>
        <li>A one-way, salted hash of your IP address, used only to limit scans per visitor. We do not store the IP address itself.</li>
      </ul>
      <p>If you don&rsquo;t share your details, the scan is deleted automatically after 14 days (7 days if the scan failed).</p>
      <h2 className="h-section pt-2 text-[20px]">Why</h2>
      <p>To show your report, email you the full audit (when email delivery is switched on), and, because you agreed to it, to let the Encircle Technologies team contact you about the results and related services.</p>
      <h2 className="h-section pt-2 text-[20px]">AI providers</h2>
      <p>The score and detected technology are worked out by our own code. To draft the AI upgrade ideas, an excerpt of the public page text we read may be sent to one AI provider: Google Gemini, or, if it is busy, a free model through OpenRouter or Groq. If none is available, our own rule-based analyst writes them. Free AI tiers may use that text to improve their services, so only public website content is ever sent. Your name and email are never sent to an AI provider.</p>
      <h2 className="h-section pt-2 text-[20px]">Your choices</h2>
      <p>You can ask us to delete your details or your scan at any time by replying to the audit email or contacting Encircle Technologies through the main website.</p>
    </article>
  );
}
