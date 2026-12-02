# Contributing to Unpile

Thanks for helping. Unpile is a small project, so please open an issue before a large change.

## Setup

- Node.js 26 (see `.nvmrc`; 24 or later works) and pnpm 12 (`npm install -g pnpm@12`).
- `pnpm install`
- `pnpm run e2e:install` once, for Playwright's Chromium (it needs sudo for system libraries).

## Commands

| Command | What it does |
|---|---|
| `pnpm dev` | The app on http://localhost:5173 and the API on http://127.0.0.1:8787, with the fixture model. No keys needed. |
| `pnpm run check` | Format check, lint, typecheck and unit tests. Run it before every commit. |
| `pnpm test` | Unit tests (Vitest projects `core`, `web` and `worker`). |
| `pnpm run e2e` | Builds the app, starts a local Worker with the fixture model, and runs Playwright. |
| `pnpm run format` | Formats every file with Prettier. |
| `pnpm run fixtures` | Regenerates the fictional letters, mail and sample. |

## Commit style

[Conventional Commits](https://www.conventionalcommits.org/): `feat:`, `fix:`, `test:`, `refactor:`, `docs:`, `build:`, `ci:`, `chore:`. One logical change per commit, in the imperative mood, with a subject of at most 72 characters. Every commit passes `pnpm run check`, and each `feat` commit includes its tests.

## Rules that matter here

- The server never stores or logs letter content. See `CLAUDE.md` and `docs/adr/0001-keep-letter-content-off-the-server.md`.
- Every user-visible string lives in `apps/web/src/lib/strings.ts`.
- No new runtime dependency without an ADR in `docs/adr/`.

## Fixtures are fictional

Never commit a real letter, bill, email or any personal data. Fixtures use invented companies and people, `example` and `.invalid` domains, and the example numbers from the IBAN registry.
