# Smart Campus Room Availability Checker

A small React + TypeScript app that checks whether one fictional campus room (Room B-204)
can be booked for a time slot. It never creates, confirms or changes a booking.
All data is fictional: current time 09:00 (540 min) and one existing booking 10:00–11:00 (600–660).
An optional "Explain this result" panel uses a mock AI adapter (no network, no API key).

## Setup
Requires Node.js 18+ and npm.

```bash
npm ci          # install exact versions from package-lock.json
npm run dev     # http://localhost:5173
```

## Checks
| Command | What it checks |
|---|---|
| `npm test` | unit tests (Vitest): booking rules `src/booking.test.ts`, explanation adapter `src/explanation.test.ts` |
| `npm run typecheck` | TypeScript types |
| `npm run lint` | ESLint |
| `npm run build` | production build |

## Booking rules (acceptance criteria)
- AC1 start time is in the future (after 09:00)
- AC2 duration is > 0 and ≤ 120 minutes
- AC3 overlapping bookings are unavailable; touching intervals are allowed
- AC4 a blocked room is unavailable
- AC5 the result is clear and existing bookings remain unchanged
- AC6 invalid inputs show understandable feedback

Times are entered as minutes after midnight (0–1440).

## Structure
- `src/booking.ts` — pure availability rules (`evaluateBooking`, `canBook`)
- `src/explanation.ts` — mock explanation adapter, input/output validation
- `src/App.tsx` — UI
- `AGENTS.md` — rules for AI coding agents

## Workflow
Work happens on feature branches linked to an issue; changes reach `main` only through a reviewed pull request.
