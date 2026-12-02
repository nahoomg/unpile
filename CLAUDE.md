# Unpile

Unpile is an open-source installable web app (PWA) that turns paper mail into a short, checked to-do list.
- **Reads** a photo, a PDF or a forwarded email on the device (pdf.js, Tesseract.js).
- **Extracts** what the letter asks for (pay, attend, reply) with one cheap Gemini call through our Worker, or with on-device heuristics.
- **Checks** every field against the letter's own text and highlights where it came from.
- **Reminds** with device-encrypted web push or a calendar file, and merges follow-up letters into one item.

The servers never store letter content in plaintext.

Docs, read by path (don't @-import them): spec `docs/SPEC.md`, phases `docs/PLAN.md`, session log `docs/PROGRESS.md`, decisions `docs/adr/`.

## Session protocol (every session)
1. Read `docs/PLAN.md` and `docs/PROGRESS.md` first, then the `docs/SPEC.md` sections the current phase cites.
2. Work only on the next unchecked phase. Never start the phase after it.
3. Before ending: tick finished tasks in `docs/PLAN.md`, append a `docs/PROGRESS.md` entry from its template, and commit both.
4. The `ship-phase` skill (`/ship-phase`) runs the whole loop for one phase.

## Commands
- Install: `pnpm install` (Node 26, pnpm 12)
- Dev: `pnpm dev`. App on http://localhost:5173, API on http://127.0.0.1:8787, fixture model, no keys needed.
- Before every commit: `pnpm run check` (format check, lint, typecheck, unit tests)
- Unit tests: `pnpm test`. One project: `pnpm exec vitest run --project worker`. One criterion: `pnpm exec vitest run -t "AC4.1"`
- End-to-end (builds the app, starts wrangler dev with the fixture model): `pnpm run e2e`. One spec: `pnpm exec playwright test e2e/items.spec.ts`
- Typecheck: `pnpm run typecheck`. Lint: `pnpm run lint`. Format: `pnpm run format`
- Worker types, after editing `wrangler.jsonc`: `pnpm --filter @unpile/worker run types`
- Local D1 migrations: `pnpm --filter @unpile/worker run db:migrate`
- Fixtures: `pnpm run fixtures`. Inbound mail, locally: `pnpm run send-mail fixtures/mail/lakeside-invoice.eml --to <address>`
- Only the human runs: `wrangler login`, `wrangler deploy`, any `wrangler secret` command, anything with `--remote`, `pnpm run deploy`, `pnpm run gemini:smoke`.

## Architecture boundaries (what may import what)
- `packages/core` (`@unpile/core`) is pure TypeScript shared by the app and the Worker:
  - API types and validators, crypto (recovery code, keys, signing, RFC 8291, VAPID, HPKE);
  - extraction schema and prompt, parsers, verification, dedupe, heuristics, `.ics`.

  It uses only WebCrypto, `@noble/*` and `@hpke/core`: no DOM, Workers or Node APIs.
- `apps/web` (`@unpile/web`) is the Svelte 5 PWA. `src/lib/` holds browser logic (IndexedDB, reading, API client, push). `src/routes/` and `src/components/` are UI only and call `src/lib/`.
- `apps/worker` (`@unpile/worker`) is one Cloudflare Worker: `/api/*`, `email()` and `scheduled()`. It also serves the built app as static assets. Outbound HTTP goes only through `deps.fetch`.
- `apps/web` and `apps/worker` never import each other. `scripts/` and `e2e/` are tooling; app code never imports them.

## Rules that differ from defaults
- The server never stores or logs letter content: text, images, extraction results, email bodies or notification text.
  - The Worker logs only through `log.event(name, fields)`, with numbers, booleans and fixed enums. Lint bans `console` everywhere else.
  - Inbound email is HPKE-sealed to the device before any storage, and never parsed on the server.
  - Notification payloads are encrypted on the device. The server never receives `p256dh` or `auth`.
- Model output is untrusted. A field counts as checked only after `verifyField` (SPEC §5.3). Render every model and document string as text: no `{@html}`, no `innerHTML`, and never render email HTML.
- The Worker calls only Gemini, Turnstile siteverify and allowlisted push services (SPEC §7.3), over HTTPS.
- Every `/api/*` route except `health`, `config` and `devices` requires a valid signature (SPEC §4.2).
- Check quotas and reserve budget before calling the model; refund on failure (SPEC §5.7).
- Due dates are `CivilDate` values. Never parse `YYYY-MM-DD` with `new Date()`.
- The recovery secret and private keys never leave the device. Private keys are non-extractable CryptoKeys.
- Self-host everything the app loads, the OCR engine and language data included. No CDNs, web fonts, analytics or third-party scripts, except Turnstile.
- Every user-visible string lives in `apps/web/src/lib/strings.ts`.
- No new runtime dependency without an ADR.

## Testing rules
- Every acceptance criterion has a test whose name starts with its ID, such as `AC4.2 accepts one OCR error in a long quote`.
- Unit tests never touch the network. They use `MODEL_PROVIDER=fixture`, empty Turnstile keys (dev-skip), generated VAPID keys and an injected `fetch`.
- Use the known-answer vectors: RFC 8291 Appendix A and SPEC §9.2.
- Worker tests run in workerd through `@cloudflare/vitest-plugin`, with D1 migrations applied in `test/setup.ts`.
- Web unit tests use `fake-indexeddb/auto`. UI behaviour is tested in Playwright.
- E2E runs Chromium with the Pixel 7 profile, the clock installed at 2026-12-20T09:00:00Z and timezone Europe/Dublin. It fails on any CSP violation, console error or uncaught exception.
- Fixtures are fictional: IBAN-registry example numbers, `example` and `.invalid` domains, invented companies. Never commit real letters or personal data.

## Git rules
- One branch per phase, `phase-<N>-<slug>`, cut from an up-to-date main: `git switch main && git pull --ff-only`.
- Conventional Commits (`feat:`, `fix:`, `test:`, `refactor:`, `docs:`, `build:`, `ci:`, `chore:`): one logical change per commit, imperative mood, subject of at most 72 characters.
- From the first code commit on, every commit passes `pnpm run check`. Each `feat` commit includes the tests for what it adds.
- Use the planned commit messages in `docs/PLAN.md`. Record any deviation, and why, in PROGRESS.
- Never commit secrets, `.dev.vars`, `.env` files, `dist/`, `.wrangler/` or `.claude/state/`.
- Never force-push and never push to main. The only push to main is Phase 0's initial `gh repo create --push`.
- One PR per phase, opened with `gh pr create`. The human merges it with a merge commit (no squash, no rebase).

## Known gotchas
- iOS delivers web push only to a Home Screen web app (iOS 16.4+), and every push must show a notification. Home Screen apps also have storage separate from Safari, so users should install before they use the app.
- In `email()`, `message.raw` is a one-shot stream. Reject with `message.setReject(reason)`. To test locally, POST the raw RFC 5322 message (with a `Message-ID`) to `/cdn-cgi/local/email?from=<sender>&to=<recipient>` (wrangler 4.169; older releases used `/cdn-cgi/handler/email`). A rejection answers 400 "Worker rejected email with the following reason: …".
- Static assets answer before the Worker does, so `assets.run_worker_first` must list `/api/*` and `/__scheduled`.
- `@cloudflare/vitest-pool-workers` is deprecated. Use `@cloudflare/vitest-plugin` (`cloudflareTest()`) and import from `cloudflare:test`. It fails when `apps/web/dist` is missing, so the worker's Vitest config creates a placeholder.
- `@hpke/core` can't open with a lone non-extractable private key. Pass `{ privateKey, publicKey }` as `recipientKey`, and import public keys as extractable.
- TypeScript stays on 6.0.x, because typescript-eslint and svelte-check don't support 7 yet.
- Gemini structured output goes in `generationConfig.responseFormat.text`, with `mimeType: "APPLICATION_JSON"`. The output price includes thinking tokens; 3.5 Flash-Lite defaults to minimal thinking.
- WebCrypto ECDSA signatures are raw `r||s` (64 bytes), which is what JWT ES256 needs. Don't DER-encode them.
- `wrangler dev` reads `.dev.vars`, which Claude may not read or write. Non-secret dev defaults live in `apps/worker/dev.defaults.env`.
- `scripts/copy-ocr-assets.ts` copies tesseract.js assets into `apps/web/public/ocr/` (gitignored). Keep `workerBlobURL: false`, so the CSP needs no `blob:` workers.
- The Stop hook blocks the end of a turn while typecheck or unit tests fail, and gives up after 3 tries. Fix the failure; never work around the hook. Only the human may create `.claude/state/allow-red` to pause it.
- Pro plan limits: one phase per session. If usage runs low, stop at a green commit, write PROGRESS with the exact next step, and end the session.
