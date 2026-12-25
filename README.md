# Habits

A private habit tracker for iPhone. It is a web app that installs to the Home Screen, works offline and
keeps all data on the device, with an online backup for those who want one. React, TypeScript, Vite and IndexedDB (through Dexie).

## Commands

| Command | Does |
| --- | --- |
| `npm run dev` | Start it at http://localhost:5173 |
| `npm test` | Unit, storage and architecture tests |
| `npm run e2e` | Browser tests, then a speed test with 60 habits over 5 years (uses installed Chrome) |
| `npm run lint` / `npm run typecheck` | Static checks |
| `npm run build` | Production build in `dist/` |
| `npm run icons` | Redraw the app icons |

## Structure

Imports point one way. `tests/architecture.test.ts` fails if they do not.

| Folder | Holds | May import |
| --- | --- | --- |
| `src/domain` | Dates, habits, streaks, statistics. Plain functions. | nothing |
| `src/application` | Use cases, backup format, the `HabitRepository` interface | domain |
| `src/data` | The IndexedDB repository, safety copies and saved preferences | domain, application |
| `src/app` | React hooks, context and the shell around each screen | the above, but not the database |
| `src/components` | Pieces used by more than one screen | the above |
| `src/pages` | One folder per screen. Pages never import each other. | the above |
| `src/main.tsx` | Connects the concrete classes | everything |

## Where to change things

- **Neutral colors, spacing and font:** `src/theme/tokens.css`. The font, PT Root UI, is in `public/fonts` with its license, which asks that the files stay unmodified.
- **Text size:** write `calc(14px * var(--type))`, so that text follows the size the user chose. `tests/textSize.test.ts` checks it.
- **Palettes:** `src/theme/palettes.ts`. A new one is one line. Never rename an id, because phones have saved it.
- **Habit colors:** a habit has a place, and the chosen palette decides its color there, through `src/components/waveColor.ts`.
- **Categories:** `src/application/categoryService.ts` changes them, `src/domain/sections.ts` groups a day by them.
- **Marks in Progress:** `src/pages/Progress/MarkRow.tsx`, and `YearRow.tsx` for a year. The stretches of time are in `src/domain/period.ts`
- **Icons to choose from:** `src/components/habitIcons.ts`
- **The light on Today:** `src/components/light`. `film.ts` turns light into pixels and `lines.ts` says what is painted, and `joining.ts` moves it when everything is done.
- **Opening screen:** `src/components/start/Opening.tsx`. Browser tests hide it, except `e2e/opening.spec.ts`.
- **Settings:** a row in `src/pages/Settings/SettingsPage.tsx`, and a sheet of its own that the row opens.
- **Starter habits:** `src/components/starterHabits.ts`
- **Streak and skip rules:** `src/domain/stats.ts` and `src/domain/due.ts`, with tests in `tests/stats.test.ts` and `tests/skip.test.ts`
- **Changing how often:** `src/domain/schedule.ts` keeps the schedule from before, and `scheduleOn` in `src/domain/habit.ts` finds the one for a day. Never read `habit.schedule` for a day in the past
- **Sounds:** `src/components/sound`. `glow.ts` has the notes, `synth.ts` what they are made with, and `player.ts` when a phone lets them play. No audio files. Test on a real iPhone, because WebKit in the tests has no Web Audio
- **Quick amounts:** `src/domain/quickAmounts.ts` chooses the numbers on the buttons
- **Habits to avoid:** `src/domain/avoid.ts`, with tests in `tests/avoid.test.ts`
- **Saved fields:** add a new `version()` in `src/data/dexieHabitRepository.ts`, raise `BACKUP_VERSION`, and handle old files in `src/application/backup.ts`
- **Safety copies:** what is kept in `src/application/safetyCopy.ts`, when they are made in `src/application/safetyService.ts`
- **Online backup:** `src/application/online`. `sync.ts` compares and merges, `onlineBackup.ts` decides when.

## Online backup

The published app uses a server of its own, named by `VITE_BACKUP_URL` in the workflow. To try it here, run `npm run dev` in `server`, which prints the sign-in codes, and
start the app with `VITE_BACKUP_URL=http://localhost:8787`. The tests in `tests/online*.test.ts` use the real server
code, and are skipped where the `server` folder is missing.

## Put it on an iPhone

1. Push to `main` in a GitHub repository. On the free plan the repository must be public. It holds only code, never your habits.
2. In the repository, open Settings → Pages and set Source to **GitHub Actions**.
3. When the workflow finishes, open the address in Safari or Chrome on the iPhone, then Share → Add to Home Screen. Leave Open as Web App on.

The app id in `vite.config.ts` is `/habits/`, for a repository named `habits`. Change it there if yours has another name, before anyone installs the app.

Data belongs to the web address. If you change the address, save a backup first and restore it at the new one.

Decisions and their reasons are in [docs/adr](docs/adr).
