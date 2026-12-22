import { Aura, HeroGrid, Reveal } from "@/components/motion";
import { ArrowRightIcon, FileIcon, GaugeIcon, GlobeIcon, LayersIcon, PlayIcon, SearchIcon, ShieldIcon, SparkIcon } from "@/components/icons";
import { ScoreRing } from "@/components/score-ring";
import { ScanForm } from "./scan-form";

export const metadata = { title: "Free AI Integration Readiness Check" };
// The scan runs in this function after the redirect (Vercel Hobby allows up to 300 s).
export const maxDuration = 300;

/* Below the hero: three compact sections in the health checker's card style, with encircle-ai's card hover. */
const STEPS = [
  { icon: <GlobeIcon size={19} />, title: "Enter your website", body: "Type your web address. Business type and goal are optional. No sign-up." },
  { icon: <SearchIcon size={19} />, title: "We check your public pages", body: "We see what your site is built with and how visitors use it, in about a minute." },
  { icon: <FileIcon size={19} />, title: "Get your score and ideas", body: "Your score and 3–4 practical AI ideas on screen, plus a PDF to keep or share." },
];

const DELIVERABLES = [
  { icon: <GaugeIcon size={19} />, title: "A score out of 100", body: "How easy it is to add AI to the site you already have." },
  { icon: <LayersIcon size={19} />, title: "What your site runs on", body: "Platform, chat, search and forms, found automatically." },
  { icon: <SparkIcon size={19} />, title: "3–4 AI ideas that fit", body: "What each does, what you gain, how we'd add it." },
  { icon: <PlayIcon size={19} />, title: "A free demo", body: "One click, and our team shows an idea on your site." },
];

const EXAMPLE_IDEAS = [
  { title: "Skin-type & routine shopping assistant", effort: "Quick win" },
  { title: "Product & order help chat", effort: "Quick win" },
  { title: "Richer product details for search", effort: "Some setup" },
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
        <Reveal as="h1" r={1} className="h-display hero-title mx-auto max-w-[1000px]">
          See which <span className="brand-gold brand-gold--mark">AI</span> upgrades your website can add <span className="brand-gold">— without a rebuild</span>
        </Reveal>
        <Reveal as="p" r={2} className="mx-auto mt-5 max-w-[620px] text-lead leading-relaxed text-secondary md:text-sub">
          We check your public pages, see what your site is built with, and suggest practical AI features that work with what you already have.
        </Reveal>
        <Reveal r={3} className="mx-auto mt-9 max-w-[720px] rounded-[var(--radius-lg)] border border-white/80 bg-white/85 p-5 shadow-[0_30px_80px_-40px_rgba(15,23,42,0.35)] backdrop-blur md:p-7">
          <ScanForm />
        </Reveal>
      </section>

      {/* 1. How it works */}
      <section id="how" className="scroll-mt-32 pb-[var(--section-gap)]" aria-labelledby="how-title">
        <Reveal className="mb-7 text-center">
          <p className="eyebrow-pill eyebrow-pill--light mb-3">How it works</p>
          <h2 id="how-title" className="h-display text-title">
            Three steps, <span className="brand-gold">about a minute</span>
          </h2>
        </Reveal>
        <ol className="mx-auto grid max-w-[1176px] gap-5 md:grid-cols-3">
          {STEPS.map((st, i) => (
            <Reveal as="li" key={st.title} r={i} className="ec-card card-lift p-5 md:p-6">
              <span aria-hidden className="ec-num">
                0{i + 1}
              </span>
              <span className="ec-tile ec-icon">{st.icon}</span>
              <h3 className="mt-5 text-sub font-bold tracking-[-0.01em] text-heading">{st.title}</h3>
              <p className="mt-2 text-body leading-[1.55] text-secondary">{st.body}</p>
            </Reveal>
          ))}
        </ol>
      </section>

      {/* 2. What you get: four compact cards + a real-looking example (its ring counts up in score colours) */}
      <section id="what" className="scroll-mt-32 pb-[var(--section-gap)]" aria-labelledby="what-title">
        <div className="mx-auto grid max-w-[1176px] items-stretch gap-6 lg:grid-cols-[1fr_1fr]">
          <div>
            <Reveal className="mb-6">
              <p className="eyebrow-pill eyebrow-pill--light mb-3">What you get</p>
              <h2 id="what-title" className="h-display text-title">
                A free report in <span className="brand-gold">plain English</span>
              </h2>
              <p className="mt-2.5 max-w-md text-lead leading-relaxed text-secondary">No jargon. Every idea is based on something we actually found on your site.</p>
            </Reveal>
            <ul className="grid grid-cols-2 gap-3 sm:gap-4">
              {DELIVERABLES.map((d, i) => (
                <Reveal as="li" key={d.title} r={i} className="ec-card card-lift p-4 sm:p-5">
                  <span className="ec-tile ec-icon">{d.icon}</span>
                  <h3 className="mt-3.5 text-body font-bold tracking-[-0.01em] text-heading sm:mt-4 sm:text-lead">{d.title}</h3>
                  <p className="mt-1.5 text-small leading-[1.5] text-secondary sm:text-body">{d.body}</p>
                </Reveal>
              ))}
            </ul>
          </div>
          <Reveal r={2} className="panel-warm card-lift aura-host relative flex flex-col overflow-hidden p-6 md:p-7">
            <Aura opacity={0.35} />
            <p className="eyebrow-pill self-start">Example report</p>
            <div className="mt-5 flex items-center gap-5">
              <ScoreRing score={76} size={112} label="Example AI readiness score" />
              <div>
                <p className="text-sub font-bold text-heading">Moderate readiness</p>
                <p className="mt-1 text-body leading-relaxed text-secondary">A skincare shop on Shopify, with standard search and product pages.</p>
              </div>
            </div>
            <p className="mt-6 text-small font-semibold text-heading">AI ideas that fit</p>
            <ul className="mt-2.5 space-y-2.5">
              {EXAMPLE_IDEAS.map((t, i) => (
                <li key={t.title} className="flex items-center gap-3 rounded-[var(--radius-card)] border border-line bg-white/90 px-4 py-3 text-body font-semibold text-heading transition-[border-color,transform] duration-300 hover:translate-x-1 hover:border-[rgba(237,168,0,0.55)]">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-gold text-caption text-brand-ink">{i + 1}</span>
                  <span className="min-w-0">{t.title}</span>
                  <span className={`ml-auto shrink-0 rounded-full px-2.5 py-0.5 text-caption font-semibold ${t.effort === "Quick win" ? "bg-success-soft text-success" : "bg-gold-wash text-gold-text"}`}>{t.effort}</span>
                </li>
              ))}
            </ul>
            <p className="mt-auto pt-5 text-caption text-secondary">Example only. Your report is based on your own website.</p>
          </Reveal>
        </div>
      </section>

      {/* 3. Safe by design + one way back to the form (replaces the separate closing call to action) */}
      <section className="pb-10" aria-labelledby="never-title">
        <Reveal className="panel-dark aura-host relative mx-auto max-w-[1176px] overflow-hidden p-6 md:p-8">
          <Aura opacity={0.3} />
          <div className="grid gap-6 md:grid-cols-[1fr_1.25fr] md:items-center">
            <div>
              <p className="flex items-center gap-2 text-caption font-semibold uppercase tracking-[0.07em] text-gold">
                <ShieldIcon size={17} /> Safe by design
              </p>
              <h2 id="never-title" className="h-display mt-3 text-section text-white">
                A passive scan of <span className="brand-gold">public pages</span>
              </h2>
              <p className="mt-2.5 text-body leading-relaxed text-inverse-soft">Findings are likely opportunities, not a full audit.</p>
              <a href="#scan" className="btn btn--gold group mt-5">
                Scan my website <ArrowRightIcon size={16} className="ec-arrow group-hover:translate-x-1" />
              </a>
            </div>
            <ul className="grid gap-3 sm:grid-cols-2">
              {NEVER.map((n) => (
                <li key={n} className="flex items-start gap-2.5 rounded-[var(--radius-card)] border border-white/10 bg-white/5 px-4 py-3 text-small leading-snug text-inverse-soft transition-colors duration-300 hover:border-[rgba(237,168,0,0.5)]">
                  <span aria-hidden className="mt-px font-bold text-gold">✕</span>
                  We never {n.charAt(0).toLowerCase() + n.slice(1)}
                </li>
              ))}
            </ul>
          </div>
        </Reveal>
      </section>
    </>
  );
}
