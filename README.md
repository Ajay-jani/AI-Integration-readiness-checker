# Encircle AI Integration Readiness Checker

A public tool for the Encircle website: a visitor enters their site address, gets an **Integration Readiness Score**,
the technology and signals we detected, and 3–4 practical AI upgrades that plug in without a rebuild. They leave their
name and email to unlock the report and receive the full audit PDF; the team follows up from `/admin`.

```bash
cp .env.example .env.local   # works as-is: no AI key needed (built-in rule-based analyst)
npm install
npm run dev                  # http://localhost:3000 (public) · http://localhost:3000/admin (team)
```

Docker (PDF attachments + JS rendering): `docker compose up -d --build` after filling `.env`.
Start with `docs/PROJECT_STATUS.md` and `docs/PLAN_COMPLIANCE.md`. Rules for contributors (human or AI): `CLAUDE.md`.
