# Implementation roadmap

| Milestone | Scope | Status |
|---|---|---|
| M0 Foundations | Scaffold, env, DB schema/migrations, design tokens, brand | ✅ done |
| M1 Evidence engine | SSRF-safe fetch, crawler, extraction, evidence store, detection rules + certainty, capabilities | ✅ done |
| M2 Intelligence | Provider layer (Gemini/Claude), business profile, catalogue opportunities, grounding, rubric, narrative | ✅ built · ⏳ live-model validation pending a key |
| M3 Product UI | Dashboard, new assessment, progress, summary, full report, methodology, access gate, print | ✅ done |
| M4 Evaluation | 30+ real-site benchmark, consultant review of profiles/opportunities, prompt tuning | ⏳ next |
| M5 Production | Supabase + Inngest + Vercel deploy, monitoring, Supabase Auth | ⏳ |
| M6 More sources | PDF/DOCX upload, app-store listings, OpenAPI specs, optional sandboxed renderer | ⏳ |
| M7 Delivery | Branded PDF export, re-assessment diff, proposal handoff | ⏳ |

## Immediate next steps
1. Add a Gemini key locally and run 5 real client-like sites; review outputs together.
2. Start the real-site benchmark set (M4).
3. Deploy to Vercel with Supabase + Inngest (M5) for internal use.
