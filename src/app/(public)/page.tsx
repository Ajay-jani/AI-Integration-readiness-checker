import type React from "react";
import { Aura, HeroGrid, Reveal } from "@/components/motion";
import { ScoreRing } from "@/components/score-ring";
import { ScanForm } from "./scan-form";

export const metadata = { title: "Free AI Integration Readiness Check" };
// The scan runs in this function after the redirect (Vercel Hobby allows up to 300 s).
export const maxDuration = 300;

const STEPS = [
  { n: "01", title: "Enter your website", body: "Your public address, and optionally your business type and main goal. No sign-up to start." },
  { n: "02", title: "We scan public pages", body: "We read robots.txt, your sitemap and key pages, and detect your platform, widgets, search and forms with fixed rules." },
  { n: "03", title: "Get your score and ideas", body: "Your Integration Readiness Score and 3–4 practical AI upgrades on screen, plus the full audit as a PDF." },
];

const DELIVERABLES = [
  { title: "Integration Readiness Score", body: "Out of 100: how easily AI features can connect through APIs, webhooks or embeddable components, without rewriting core systems." },
  { title: "Your detected tech & signals", body: "Platform or framework (Shopify, WordPress, Next.js, custom app…), chat and support widgets, search and form flows, structured data and sitemaps." },
  { title: "3–4 AI feature cards", body: "What each feature does, how it plugs in without a rebuild, and the expected business value. Quick, low-friction plug-ins first." },
  { title: "A live walkthrough, if you want one", body: "One click sends your scan to the Encircle team for a live prototype or an integration walkthrough." },
];

const NEVER = ["Log in or look behind a login", "Read your back end, code or database", "Change anything on your site", "Reach private or internal addresses"];

export default function LandingPage() {
  return (
    <>
      {/* Hero with the scan form: the one thing a first-time visitor needs to do */}
      <section className="hero relative mb-20 pt-4 text-center md:pt-10" id="scan">
        <HeroGrid />
        <Aura />
        <div className="hero-rings hidden md:block" aria-hidden>
          <div className="hero-halo" />
          <span style={{ width: 640, height: 640 }} />
          <span style={{ width: 920, height: 920 }} />
        </div>
        <Reveal as="p" dir="left" className="eyebrow-pill mb-6">
          Free AI Integration Readiness Check
        </Reveal>
        <Reveal as="h1" r={1} className="h-display mx-auto max-w-[920px] text-[36px] md:text-[60px]">
          See which <span className="mark-ai">AI</span> upgrades your website can add <span className="text-accent">— without a rebuild</span>
        </Reveal>
        <Reveal as="p" r={2} className="mx-auto mt-5 max-w-[620px] text-[16.5px] leading-relaxed text-secondary md:text-[18px]">
          We scan your site, detect your technology from real signals, and show practical AI features that plug into what you already have.
        </Reveal>
        <Reveal r={3} className="mx-auto mt-9 max-w-[720px] rounded-[28px] border border-white/80 bg-white/85 p-5 shadow-[0_30px_80px_-40px_rgba(15,23,42,0.35)] backdrop-blur md:p-7">
          <ScanForm />
        </Reveal>
      </section>

      <section id="how" className="scroll-mt-32 py-10" aria-labelledby="how-title">
        <Reveal className="mb-8 text-center">
          <p className="eyebrow mb-2">How it works</p>
          <h2 id="how-title" className="h-display text-[30px] md:text-[40px]">
            Three steps, about a minute
          </h2>
        </Reveal>
        <ol className="grid gap-4 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <Reveal as="li" key={s.n} r={i} className="card-lift rounded-[22px] border border-line bg-surface p-6 shadow-card">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-gold font-mono text-[13px] font-bold text-brand-ink">{s.n}</span>
              <h3 className="h-section mt-4 text-[19px]">{s.title}</h3>
              <p className="mt-2 text-[14.5px] text-secondary">{s.body}</p>
            </Reveal>
          ))}
        </ol>
      </section>

      <section id="what" className="scroll-mt-32 py-10" aria-labelledby="what-title">
        <div className="grid items-center gap-8 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <Reveal className="mb-6">
              <p className="eyebrow mb-2">What you get</p>
              <h2 id="what-title" className="h-display text-[30px] md:text-[40px]">
                Specific ideas, based on <span className="text-accent">facts from your site</span>
              </h2>
            </Reveal>
            <ul className="grid gap-3 sm:grid-cols-2">
              {DELIVERABLES.map((d, i) => (
                <Reveal as="li" key={d.title} r={i} className="rounded-[18px] border border-line bg-surface p-5">
                  <h3 className="font-semibold text-heading">{d.title}</h3>
                  <p className="mt-1.5 text-[14px] text-secondary">{d.body}</p>
                </Reveal>
              ))}
            </ul>
          </div>
          {/* Example from the plan, clearly labelled as an example */}
          <Reveal r={2} className="panel-warm aura-host relative overflow-hidden p-6 md:p-8">
            <Aura opacity={0.35} />
            <p className="eyebrow-pill">Example result</p>
            <div className="mt-5 flex items-center gap-5">
              <ScoreRing score={76} size={128} label="Example Integration Readiness Score" />
              <div>
                <p className="font-semibold text-heading">A skincare store on Shopify</p>
                <p className="mt-1 text-[14px] text-secondary">Standard search, product and policy content. Moderate-to-high readiness.</p>
              </div>
            </div>
            <ul className="mt-6 space-y-2.5">
              {["Skin-type & routine shopping assistant", "Product & order support chatbot", "Catalogue & schema enrichment"].map((t, i) => (
                <li key={t} className="flex items-center gap-3 rounded-full border border-line bg-white/80 px-4 py-2.5 text-[14px] font-semibold text-heading" style={{ "--r": i } as React.CSSProperties}>
                  <span className="grid h-6 w-6 place-items-center rounded-full bg-gold font-mono text-[10.5px] text-brand-ink">{String(i + 1).padStart(2, "0")}</span>
                  {t}
                  <span className="ml-auto text-[12px] font-medium text-muted">API / widget</span>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </section>

      <section className="py-10" aria-labelledby="never-title">
        <Reveal className="panel-dark aura-host relative overflow-hidden p-7 md:p-10">
          <Aura opacity={0.3} />
          <div className="grid gap-6 md:grid-cols-[1fr_1.2fr] md:items-center">
            <div>
              <p className="eyebrow-pill">Safe by design</p>
              <h2 id="never-title" className="h-display mt-4 text-[28px] text-white md:text-[36px]">
                A passive scan of public pages
              </h2>
              <p className="mt-3 text-[15px] text-[#d9d4ca]">Findings are likely opportunities, not a full audit. Every idea is tied to something we actually found on your site.</p>
            </div>
            <ul className="grid gap-3 sm:grid-cols-2">
              {NEVER.map((n) => (
                <li key={n} className="rounded-[16px] border border-white/10 bg-white/5 px-4 py-3 text-[14px] text-[#ece7dd]">
                  <span className="mr-2 font-bold text-gold">✕</span>
                  We never {n.charAt(0).toLowerCase() + n.slice(1)}
                </li>
              ))}
            </ul>
          </div>
        </Reveal>
      </section>

      <section className="py-12 text-center">
        <Reveal>
          <h2 className="h-display text-[28px] md:text-[36px]">Ready to see your score?</h2>
          <p className="mt-2 text-secondary">It is free and takes about a minute.</p>
          <a href="#scan" className="btn btn--ink mt-6">
            Scan my website
          </a>
        </Reveal>
      </section>
    </>
  );
}
