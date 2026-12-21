# ADR 0005 — Deterministic-first detection and scoring

**Status:** accepted (2026-12-21)

## Decision
- Technology and capability detection = in-house, versioned fingerprint rules (`detect-rules@…`) with explicit
  certainty rules. No LLM decides what a site runs on.
- Scores = fixed weighted rubric in code (`rubric@…`); the model supplies only categorical ratings with reasons.
- Feasibility class = rules in code.
- Opportunities limited to a versioned catalogue (`catalogue@…`).

## Why
Reproducible, explainable, testable (benchmark + unit tests), immune to model drift and to prompt injection on the
dimensions that matter most for trust.

## Consequences
New technologies need a rule (cheap to add, must come with a fixture). Rubric weights are a business choice — change
them deliberately, bump the version, and note it in CHANGELOG.
