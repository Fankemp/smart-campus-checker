## Project
Smart Campus room availability checker; one fictional room (Room B-204), fictional data.
Scope: no login, no database, no backend, no external deployments, no real personal data.
This overrides the default Supabase persistence guidance for this project.
## Constraints
Preserve AC1–AC6. AC1–AC5 are defined in src/booking.test.ts. AC6: responsive layout and clear validation messages.
No secrets in code; no new packages without approval.
## Engineering rules
Prefer pure functions and minimal changes; use at most 2 patterns, each justified in the report.
Do not mutate booking fixtures; keep responsive UI feedback.
When asked to review or draft, do not modify project files; wait for approval before applying.
## Verification
Before proposing acceptance, run `npm test`, `npm run typecheck`, `npm run lint`, and `npm run build`; report pass/fail results and do not claim unrun checks passed.
Add focused regression tests for each change.
Report outcome, rationale, test results, and changed files in plain language.
