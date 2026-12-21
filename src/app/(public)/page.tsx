import { Aura, HeroGrid, Reveal } from "@/components/motion";
import { GaugeIcon, LayersIcon, PlayIcon, SparkIcon } from "@/components/icons";
import { ScoreRing } from "@/components/score-ring";
import { ScanForm } from "./scan-form";

export const metadata = { title: "Free AI Integration Readiness Check" };
// The scan runs in this function after the redirect (Vercel Hobby allows up to 300 s).
export const maxDuration = 300;

const STEPS = [
  { n: "1", title: "Enter your website", body: "Type your web address. Your business type and goal are optional. No sign-up." },
  { n: "2", title: "We check your public pages", body: "We see what your site is built with and how visitors use it. We never log in or change anything." },
  { n: "3", title: "Get your score and ideas", body: "Your score and 3–4 practical AI ideas on screen, plus a PDF to keep or share." },
];

const DELIVERABLES = [
  { icon: <GaugeIcon />, title: "A score out of 100", body: "How easy it is to add AI to the website you already have." },
  { icon: <LayersIcon />, title: "What your site runs on", body: "Your platform, chat, search and forms, found automatically." },
  { icon: <SparkIcon />, title: "3–4 AI ideas that fit", body: "What each one does, what you gain, and how we'd add it. No rebuild." },
  { icon: <PlayIcon />, title: "A free demo, if you'd like one", body: "One click, and our team shows you an idea working on your site." },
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
        <Reveal as="h1" r={1} className="h-display mx-auto max-w-[920px] text-[36px] md:text-[60px]">
          See which <span className="mark-ai">AI</span> upgrades your website can add <span className="text-accent">— without a rebuild</span>
        </Reveal>
        <Reveal as="p" r={2} className="mx-auto mt-5 max-w-[620px] text-[16.5px] leading-relaxed text-secondary md:text-[18px]">
          We check your public pages, see what your site is built with, and suggest practical AI features that work with what you already have.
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
              <span className="grid h-10 w-10 place-items-center rounded-full bg-gold text-[16px] font-bold text-brand-ink">{s.n}</span>
              <h3 className="h-section mt-4 text-[19px]">{s.title}</h3>
              <p className="mt-2 text-[15.5px] leading-relaxed text-secondary">{s.body}</p>
            </Reveal>
          ))}
        </ol>
      </section>

      <section id="what" className="scroll-mt-32 py-10" aria-labelledby="what-title">
        <div className="grid items-center gap-10 lg:grid-cols-[1fr_1.05fr]">
          <div>
            <Reveal className="mb-7">
              <p className="eyebrow mb-2">What you get</p>
              <h2 id="what-title" className="h-display text-[30px] md:text-[40px]">
                A free report in <span className="text-accent">plain English</span>
              </h2>
              <p className="mt-3 max-w-lg text-[16.5px] leading-relaxed text-secondary">No jargon. Every idea is based on something we actually found on your site.</p>
            </Reveal>
            <ul className="space-y-4">
              {DELIVERABLES.map((d, i) => (
                <Reveal as="li" key={d.title} r={i} className="flex items-start gap-4">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] border border-[#f0dfb4] bg-gold-wash text-gold-text">{d.icon}</span>
                  <div>
                    <h3 className="text-[17px] font-semibold text-heading">{d.title}</h3>
                    <p className="mt-0.5 text-[15.5px] leading-relaxed text-secondary">{d.body}</p>
                  </div>
                </Reveal>
              ))}
            </ul>
          </div>
          {/* Example from the plan, laid out like the real report and clearly labelled as an example */}
          <Reveal r={2} className="panel-warm aura-host relative overflow-hidden p-6 md:p-8">
            <Aura opacity={0.35} />
            <p className="eyebrow-pill">Example report</p>
            <div className="mt-5 flex items-center gap-5">
              <ScoreRing score={76} size={118} label="Example AI readiness score" />
              <div>
                <p className="text-[19px] font-bold text-heading">Moderate readiness</p>
                <p className="mt-1 text-[15px] leading-relaxed text-secondary">A skincare shop on Shopify, with standard search and product pages.</p>
              </div>
            </div>
            <p className="mt-6 text-[14px] font-semibold text-heading">AI ideas that fit</p>
            <ul className="mt-2.5 space-y-2.5">
              {EXAMPLE_IDEAS.map((t, i) => (
                <li key={t.title} className="flex items-center gap-3 rounded-[16px] border border-line bg-white/90 px-4 py-3 text-[15px] font-semibold text-heading">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-gold text-[13px] text-brand-ink">{i + 1}</span>
                  <span className="min-w-0">{t.title}</span>
                  <span className={`ml-auto shrink-0 rounded-full px-2.5 py-0.5 text-[12.5px] font-semibold ${t.effort === "Quick win" ? "bg-success-soft text-success" : "bg-gold-wash text-gold-text"}`}>{t.effort}</span>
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
