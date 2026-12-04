# Project memory

## Product intent & audience

- Smart Campus room availability checker; single fictional room (Room B-204), fictional data.
- No login, no database, no backend, no external deployments, no real personal data.
- Audience: non-developer users; communication should stay plain language unless technical detail is requested.

## Brand personality & voice

- Practical, campus-oriented utility tool; no strong brand identity beyond "Smart Campus."
- Reports and explanations should be concise and non-technical by default.

## Visual design & UX direction

- Vite + React + Tailwind CSS + lucide-react stack (per `.bolt/prompt`); `@/` path alias maps to `src/`.
- UI must be responsive with immediate UI feedback.
- Tension noted: `AGENTS.md` says "minimal changes" while `.bolt/prompt` expects beautiful, production-grade design — interpretation should balance preserving behavior with acceptable design improvements.
- No visual design has been requested or established yet.

## Decisions, constraints & rationale

- **No database / no Supabase:** `@supabase/supabase-js` is in `package.json`, but the user explicitly opted out of database persistence. This overrides default Supabase guidance for this project.
- **Acceptance criteria:** AC1–AC5 are defined in test titles in `src/booking.test.ts`; AC6 is referenced but not yet defined — must be clarified before work touches it.
- **Engineering rules:** prefer pure functions; at most 2 justified patterns; do not mutate booking fixtures.
- **Review behavior:** when asked to review or draft, do not modify project files; wait for approval before applying any patch.
- **Verification before acceptance:** run `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`; report pass/fail; never claim unrun checks passed. Add focused regression tests per change.
- **Reporting:** report outcome, rationale, and test results in plain language; list changed files only when asked.
- **No new packages** without explicit approval.

## Open questions & assumptions

- AC6 definition is missing from the repo and must be supplied by the user.
- Whether `@supabase/supabase-js` should be removed from `package.json` is undecided.
- Draft patch to `AGENTS.md` was prepared but **not yet approved or applied** — awaiting user sign-off.
- No README or other project documentation exists besides `AGENTS.md`.
- "Minimal changes" vs. "beautiful, production-grade UI" needs consistent interpretation for future design tasks.