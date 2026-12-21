import { Aura, HeroGrid, Reveal } from "@/components/motion";
import { CheckIcon } from "@/components/icons";
import { ScanForm } from "./scan-form";

export const metadata = { title: "Free AI Integration Readiness Check" };
// The scan runs in this function after the redirect (Vercel Hobby allows up to 300 s).
export const maxDuration = 300;

/** Below the hero: one compact strip (it's a tool, not a landing page). */
const STEPS = [
  { title: "Enter your website", body: "No sign-up needed." },
  { title: "We check your public pages", body: "Takes about a minute." },
  { title: "Get your score and AI ideas", body: "On screen, plus a PDF." },
];
const TRUST = ["Free", "Public pages only", "We never log in", "We never change anything"];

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
          See which <span className="brand-gold">AI</span> upgrades your website can add <span className="brand-gold brand-gold--plain">— without a rebuild</span>
        </Reveal>
        <Reveal as="p" r={2} className="mx-auto mt-5 max-w-[620px] text-[16.5px] leading-relaxed text-secondary md:text-[18px]">
          We check your public pages, see what your site is built with, and suggest practical AI features that work with what you already have.
        </Reveal>
        <Reveal r={3} className="mx-auto mt-9 max-w-[720px] rounded-[28px] border border-white/80 bg-white/85 p-5 shadow-[0_30px_80px_-40px_rgba(15,23,42,0.35)] backdrop-blur md:p-7">
          <ScanForm />
        </Reveal>
      </section>

      <section id="how" className="scroll-mt-32 pb-6" aria-labelledby="how-title">
        <h2 id="how-title" className="sr-only">
          How it works
        </h2>
        <ol className="mx-auto grid max-w-4xl gap-3 md:grid-cols-3">
          {STEPS.map((st, i) => (
            <Reveal as="li" key={st.title} r={i} className="flex items-center gap-3.5 rounded-[18px] border border-line bg-surface/80 px-4 py-3.5 backdrop-blur">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gold text-[15px] font-bold text-brand-ink">{i + 1}</span>
              <span>
                <span className="block text-[15.5px] font-semibold text-heading">{st.title}</span>
                <span className="block text-[14px] text-secondary">{st.body}</span>
              </span>
            </Reveal>
          ))}
        </ol>
        <Reveal as="ul" r={3} className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[14px] text-secondary" aria-label="Safe by design">
          {TRUST.map((t) => (
            <li key={t} className="flex items-center gap-1.5">
              <CheckIcon size={16} strokeWidth={2.4} className="text-success" />
              {t}
            </li>
          ))}
        </Reveal>
      </section>
    </>
  );
}
