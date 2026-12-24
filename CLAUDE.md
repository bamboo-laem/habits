# Habits

Read [README.md](README.md) for commands, structure and where things go, and [docs/adr](docs/adr) for decisions.

- Imports point one way: domain ← application ← data, with the UI outside. Do not loosen `tests/architecture.test.ts`.
- Streak and date rules belong in `src/domain`, with a test. Use `LocalDate`, never `toISOString()` on a local time.
- Never edit a released Dexie version or rename a saved icon or color. Phones already hold that data.
- Colors and spacing come from `src/theme/tokens.css`.
- Before finishing: `npm run lint`, `npm run typecheck`, `npm test`, `npm run e2e`.
