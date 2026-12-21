# ADR 0004 — Interim shared access token; single workspace

**Status:** superseded by ADR 0007 (admin accounts) on 2026-12-21

## Decision
- One workspace ("Encircle"); schema already carries `workspace_id` on assessments for future multi-tenancy.
- `ACCESS_TOKEN` (≥24 chars) required in production. `src/proxy.ts` checks an httpOnly cookie holding SHA-256 of the token;
  `/access` sets it after a constant-time comparison. `/api/inngest` is exempt (Inngest signs its requests).

## Why
Prevents the deployment becoming an open crawler/proxy for anyone with the URL, with zero cost and no user management.

## Consequences
No per-user attribution or roles. Next step: Supabase Auth (free) with email domain restriction to Encircle staff.
