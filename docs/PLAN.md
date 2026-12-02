# Unpile: phase plan

Each phase fits in one fresh Claude Code session. Run `/ship-phase <N>`.

**Order:** 0 → 1 → (2 ∥ 3) → 4 → 5 → 6 → 7.
- Phases marked ∥ touch different packages, so they can run in separate worktrees at the same time. On the Pro plan, run them one after another.
- When the ∥ sibling merged first, run `git merge main` on your branch and resolve any conflicts (in PLAN or PROGRESS, usually). Never rebase.
- If Phase 1's go/no-go fails, Phase 6 skips push work and keeps `.ics` reminders (SPEC §3.5, item 4).

**Time box (2026):**

| Day | Phases |
|---|---|
| Thu Dec 17 | 0, 1, then the phone test |
| Fri Dec 18 | 2, 3 |
| Sat Dec 19 | 4 |
| Sun Dec 20 | 5, 6 |
| Mon Dec 21 | 7: hardening, README, deploy, v1.0.0 |
| Dec 22 – Jan 4 | Real-mail use, 1.0.x fixes, demo recording, posts |
| Tue Jan 5, 2027 | Launch |

The cut line is in SPEC §3.5.

**Every phase ends the same way:**
1. `pnpm run check` passes, and so does `pnpm run e2e`.
2. The phase's verification commands have run, and their output is in the PR.
3. The reviewer subagent finds no correctness gaps.
4. A PR is open.
5. PLAN and PROGRESS are updated.

Each `feat` commit includes the tests for what it adds.

---

## Phase 0: repo, workspace, tooling, CI
**Goal:** a public GitHub repo where the workspace installs, lints, typechecks, tests and passes a Playwright smoke test in CI. The Worker serves the app shell with its security headers. main is protected, and only merge commits are allowed.

**Tasks**
- [x] Record the SPEC §14 decisions on main as `docs: resolve open decisions` (first-session prompt), before creating the repo.
- [x] Check prerequisites and record the versions in PROGRESS: `node --version` (v26.x), `pnpm --version` (12.x), `git --version`, `gh auth status` and `jq --version`.
- [ ] Create the GitHub repo and push main, using the confirmed name: `gh repo create unpile --public --source . --remote origin --push`.
- [ ] Allow merge commits only: `gh repo edit --enable-merge-commit --enable-squash-merge=false --enable-rebase-merge=false --delete-branch-on-merge`.
- [x] `git switch -c phase-0-scaffold`
- [x] Root files exactly as in SPEC §12.2–§12.4, plus `.editorconfig`.
- [x] Install every dependency in SPEC §12.1 at the listed versions, and commit `pnpm-lock.yaml`. If pnpm reports ignored build scripts, approve only `esbuild` and `workerd`.
- [x] Ask the human to run `pnpm run e2e:install` in their own terminal. It needs sudo once, for Chromium's system libraries.
- [x] `packages/core`: `package.json`, both tsconfigs, `vitest.config.ts`, `src/index.ts`, `src/b64.ts` (base64url encode and decode, no padding) and `src/version.ts` (`VERSION = "0.0.0"`).
- [x] `apps/worker`:
  - `wrangler.jsonc` and `dev.defaults.env` as in SPEC §12.5, `vitest.config.ts` (§12.4) and `test/setup.ts`;
  - `migrations/0001_init.sql`, exactly as in SPEC §8.1;
  - `src/index.ts`: `createApp(deps)` returning `fetch`, `email` and `scheduled` handlers, and a default export built with `{ fetch: globalThis.fetch, now: Date.now }`. `email` and `scheduled` do nothing yet;
  - `src/router.ts` (method and path patterns with `:params`), `src/env.ts` (typed env reader and the §9.5 guardrail helpers), `src/errors.ts` (§4.3 bodies) and `src/log.ts` (`log.event(name, fields)`, one JSON line per event);
  - `GET /api/health` and `GET /api/config` (§4.4). Unknown `/api/*` routes return 404 `not_found`. Every API response gets the §9.4 API headers;
  - generate `worker-configuration.d.ts` with `pnpm --filter @unpile/worker run types`.
- [x] `apps/web`:
  - `index.html`, `svelte.config.js` (`vitePreprocess`) and `vite.config.ts`: the Svelte plugin; vite-plugin-pwa with `strategies: "injectManifest"`, `srcDir: "src"`, `filename: "sw.ts"`, `injectRegister: false`, `registerType: "prompt"`, the §10.5 manifest and `injectManifest.globIgnores: ["ocr/**", "sample/**"]`; dev server port 5173 with `/api` proxied to `http://127.0.0.1:8787`;
  - `src/main.ts` (mount the app; register the service worker with `virtual:pwa-register`), `src/App.svelte` with `src/lib/router.ts` (hash routes `#/`, `#/item/:id`, `#/settings`, `#/privacy`, `#/restore`), `src/lib/strings.ts` (§10.3), `src/styles/tokens.css` (§10.4) and `src/routes/Home.svelte` (the empty state);
  - `src/sw.ts`: precache, a navigation fallback to `index.html` that skips `/api/`, and cache-first for `/ocr/` and `/sample/`;
  - `public/_headers` (§9.4), `public/icons/icon.svg`, `scripts/make-icons.ts` and the generated PNGs.
- [x] `scripts/copy-ocr-assets.ts` (§6.4) and `scripts/worker-dev.ts` (§12.5).
- [x] `e2e/fixtures.ts` with the clock, the error collector and the request recorder (§12.4), and `e2e/smoke.spec.ts`.
- [x] `.github/workflows/ci.yml` (§12.6).
- [x] Docs and repo files:
  - LICENSE: MIT, 2026, with the name from `gh api user --jq '.name // .login'`;
  - README stub: a one-sentence pitch and status "in development";
  - CONTRIBUTING.md: setup, commands, commit style, and the fictional-fixtures rule;
  - CHANGELOG.md: Keep a Changelog, with an `Unreleased` section.
- [x] `docs/adr/0002-use-a-pnpm-monorepo-with-svelte-vite-and-one-worker.md` from the template.
- [ ] Push, open the PR, and wait for CI to pass.
- [ ] Protect main. CI must have passed once first, so GitHub knows the `ci` check:
  ```bash
  gh api -X PUT "repos/{owner}/{repo}/branches/main/protection" --input - <<'EOF'
  {"required_status_checks":{"strict":true,"contexts":["ci"]},"enforce_admins":true,"required_pull_request_reviews":null,"restrictions":null,"allow_force_pushes":false,"allow_deletions":false}
  EOF
  ```

**Acceptance criteria**
- `pnpm run check` and `pnpm run e2e` exit 0 locally.
- CI is green on the PR, including `ci`.
- `GET /api/health` returns `{"ok":true,"version":"0.0.0"}`. `GET /api/config` returns the §4.4 shape, with `serverTime` within 5 s of the real current time.
- `/` shows "Nothing to do" and carries the §9.4 headers (the first part of AC7.1).
- main requires `ci`, and the repo allows merge commits only.

**Tests to add**
- `packages/core/test/b64.test.ts`: round trips, no padding, URL-safe alphabet.
- `apps/worker/test/health.test.ts`: health, the config shape, a 404 body for an unknown route, the API headers, and that `env.ENVIRONMENT` is `test` (the Miniflare bindings must override the production vars in `wrangler.jsonc`).
- `e2e/smoke.spec.ts`: health through the server, the empty state, and the CSP header on `/`.

**Verification (expected output)**
- `pnpm install --frozen-lockfile`: finishes with no errors.
- `pnpm run check`: exits 0. Vitest lists projects `core`, `web` and `worker`, with no failed tests.
- `pnpm run build && ls apps/web/dist`: includes `index.html`, `sw.js` and `manifest.webmanifest`.
- `pnpm run e2e`: every smoke test passes, with `0 failed`.
- `gh pr checks --watch`: every check passes.
- `gh api "repos/{owner}/{repo}/branches/main/protection" --jq .required_status_checks.contexts`: `["ci"]`.

**Planned commits**
1. `build: scaffold pnpm workspace with core, web and worker packages`
2. `build: add TypeScript, ESLint, Prettier and Vitest configuration`
3. `feat(core): add base64url helpers and version`
4. `feat(worker): add health and config endpoints, errors, event log and schema`
5. `test(e2e): add Playwright config, local worker script and smoke test`
6. `feat(web): add app shell, empty state, PWA manifest and security headers`
7. `ci: add check and e2e jobs with aggregate ci job`
8. `docs: add README, CONTRIBUTING, CHANGELOG and LICENSE`
9. `docs(adr): record the monorepo and stack decision`

**Files:** `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `.nvmrc`, `.editorconfig`, `tsconfig*.json`, `eslint.config.js`, `.prettierrc.json`, `.prettierignore`, `vitest.config.ts`, `playwright.config.ts`, `packages/core/**`, `apps/worker/**`, `apps/web/**`, `scripts/copy-ocr-assets.ts`, `scripts/worker-dev.ts`, `scripts/make-icons.ts`, `e2e/*`, `.github/workflows/ci.yml`, `README.md`, `CONTRIBUTING.md`, `CHANGELOG.md`, `LICENSE`, `docs/adr/0002-use-a-pnpm-monorepo-with-svelte-vite-and-one-worker.md`

---

## Phase 1: identity, signed API and the push spike
**Goal:** a device registers with keys from its recovery code, makes signed requests, and receives a device-encrypted test notification from the cron. Proven on a real Android phone and a Linux desktop.

**Tasks**
- [x] `packages/core`:
  - `crockford.ts`: encode and decode; decoding ignores case, spaces and hyphens, and reads I and L as 1 and O as 0;
  - `recovery.ts`: generate, format and parse codes with the checksum (§9.2);
  - `keys.ts`: derive the sign, HPKE and backup keys (§9.2), `deviceIdFromPublicKey`, and JWK helpers;
  - `signing.ts`: the canonical string, `signRequest` and `verifyRequest` (§4.2);
  - `webpush.ts` (§7.2), `vapid.ts` (§7.3) and `hpke.ts` (seal and open in the §4.6 format);
  - `api.ts`: types and validators for config, devices, status, push and reminders (§4.1, §4.4).
- [x] `apps/worker`:
  - `auth.ts`: `requireDevice` (§4.2), with the 60 s key cache and the hourly `last_seen_at` update;
  - `turnstile.ts`: siteverify through `deps.fetch` (secret, response and `CF-Connecting-IP`), checking `success` and the hostname; dev skip per §9.5;
  - `devices.ts`: `POST /api/devices`. Derive the ID from the JWK; return 201 for a new device, 200 for an existing one, and 409 for an HPKE key mismatch;
  - `status.ts`: `GET /api/status` (§4.4), reading the usage, intake and mail tables and the push state;
  - `push.ts`: `PUT` and `DELETE /api/push` with the allowlist, and `sendPush(endpoint, payload, ttl, urgency)` with VAPID;
  - `reminders.ts`: `PUT`, `DELETE` and `GET /api/reminders`, with the §4.1 limits, `no_push` and `too_many`;
  - `cron.ts`: the §7.3 sending loop with backoff, and deleting usage rows older than 35 days;
  - `test-routes.ts`: `GET /api/__test/reminders`, present only when `ENVIRONMENT` is `test`;
  - the §9.5 guardrails for registration and push.
- [x] `apps/web`:
  - `lib/db.ts` with every §8.3 store;
  - `lib/api.ts`: signed fetch, the server-time offset from `/api/config`, typed errors;
  - `lib/turnstile.ts`: load Turnstile's script only when a site key is set, render an invisible Managed widget and resolve its token; otherwise `dev-skip`;
  - `lib/identity.ts`: `ensureIdentity()` creates the secret, keys and registration on first need; also `restore(code)` and `recoveryCode()`;
  - `lib/push.ts` (§7.1) and `lib/reminders.ts` (upload, delete, local store, test notification, re-upload when the subscription changes);
  - `src/sw.ts`: the `push` and `notificationclick` handlers (§7.4);
  - `routes/Settings.svelte` with the Notifications and Recovery code sections (§10.1), including the iOS install steps, and `routes/Restore.svelte`.
- [x] `scripts/vapid-keys.ts`: prints `VAPID_PUBLIC_KEY=<base64url>` and `VAPID_PRIVATE_JWK='<json>'`.
- [x] `e2e/notifications.spec.ts`, using `stubPush` (§12.4).
- [x] `docs/adr/0003-identify-devices-by-recovery-code-without-accounts.md`.
- [ ] Ask the human to run SPEC §13.1's Phase 1 steps 1–7, and to give you the database ID, VAPID public key, Turnstile site key and contact address. Commit them as `chore(worker): set production database and public keys`, then run `pnpm --filter @unpile/worker run types`.
- [ ] After the human merges and deploys (§13.1, step 8), they run AC6.8 on their phones. The next session records the results in PROGRESS before starting Phase 2. A NO-GO applies cut line item 4.

**Acceptance criteria:**
- AC1.2 (registration and key storage; Phase 4 triggers it from the first letter), AC1.3, AC1.4 and AC1.5;
- AC6.1, AC6.2, AC6.3, AC6.4, and AC6.8 (manual);
- AC7.7 (the registration and push parts).

**Tests to add**
- `packages/core/test/`:
  - `recovery.test.ts`: AC1.3;
  - `keys.test.ts`: AC1.4, the §9.2 vector;
  - `signing.test.ts`: the canonical string, plus a sign-and-verify round trip and tampering cases;
  - `webpush.test.ts`: AC6.1, the RFC vector, plus a random-key payload decrypted with `http_ece`;
  - `vapid.test.ts`: AC6.2, verified with `node:crypto`;
  - `hpke.test.ts`: seal and open with a non-extractable key pair; a wrong `info` fails; byte 0 is `0x01`.
- `apps/worker/test/`:
  - `devices.test.ts`: AC1.2's server side (201, 200, 409), the dev skip, and AC7.7's registration refusals;
  - `auth.test.ts`: every AC1.5 case;
  - `push.test.ts`: AC6.4;
  - `cron.test.ts`: AC6.3, with an injected `fetch` that records headers and answers 201, 410 or 503;
  - `reminders.test.ts`: limits, `no_push` and `too_many`.
- `e2e/notifications.spec.ts`: **Enable notifications** registers the device (`POST /api/devices` 201) and uploads the endpoint (`PUT /api/push` 204). **Send a test notification** creates `test` in `testReminders()`, with ciphertext only.

**Verification (expected output)**
- `pnpm exec vitest run --project core`: all pass, including the `AC1.4` and `AC6.1` tests.
- `pnpm exec vitest run --project worker`: all pass.
- `pnpm run vapid-keys`: two lines. The first is `VAPID_PUBLIC_KEY=` followed by 87 characters starting with `B`; the second starts with `VAPID_PRIVATE_JWK='{"kty":"EC"`.
- `pnpm exec playwright test e2e/notifications.spec.ts`: passes.
- Manual, by the human after deploying: an AC6.8 result table in PROGRESS (device, browser, delivered yes or no, delay).

**Planned commits**
1. `feat(core): add Crockford base32, recovery codes and key derivation`
2. `feat(core): add request signing and API validators`
3. `feat(core): add RFC 8291 encryption, VAPID tokens and HPKE sealing`
4. `feat(worker): add device registration, Turnstile and signed-request auth`
5. `feat(worker): add push endpoints, reminders, cron sender and test routes`
6. `feat(web): add IndexedDB store, identity and signed API client`
7. `feat(web): add notification settings, test reminder and push handling`
8. `chore: add VAPID key script`
9. `docs(adr): record recovery-code identity without accounts`
10. `chore(worker): set production database and public keys`

**Files:** `packages/core/src/{crockford,recovery,keys,signing,webpush,vapid,hpke,api}.ts`, `packages/core/test/*`, `apps/worker/src/{auth,turnstile,devices,status,push,reminders,cron,test-routes}.ts`, `apps/worker/test/*`, `apps/worker/wrangler.jsonc`, `apps/worker/worker-configuration.d.ts`, `apps/web/src/lib/{db,api,turnstile,identity,push,reminders}.ts`, `apps/web/src/sw.ts`, `apps/web/src/routes/{Settings,Restore}.svelte`, `scripts/vapid-keys.ts`, `e2e/notifications.spec.ts`, `docs/adr/0003-identify-devices-by-recovery-code-without-accounts.md`

---

## Phase 2 ∥ 3: capture and on-device reading
**Goal:** photos and PDFs become stored documents with page images, text and word boxes. They're read on the device, with progress and clear errors.

**Tasks**
- [x] `fixtures/letters/*.html`: the four letters in SPEC §15.1.
- [x] `scripts/make-fixtures.ts`, as in §15.1:
  - PDFs, `.txt` files, the PNG and the scanned PDF;
  - `public/sample/brightwater-bill.png`;
  - the two `.eml` files;
  - the sample reading copy, only when `fixtures/model/brightwater-bill.json` exists.

  Run `pnpm run fixtures`, and commit the outputs.
- [x] `apps/web/src/lib/reading/`:
  - `image.ts` (§6.2) and `pdf.ts` (§6.3);
  - `ocr.ts` (§6.4): one lazily created worker, the languages from settings, and progress;
  - `text.ts` (§6.5): document text, spans, and the 12,000-character cut with its flag;
  - `pipeline.ts`: files in, a stored document out, with progress events and typed errors for the §6.1 limits.
- [x] Store documents and page images in IndexedDB.
- [x] UI:
  - `components/CaptureSheet.svelte`: **Take a photo**, **Choose a file**, **Try a sample letter**. The sample reads `/sample/brightwater-bill.png` through the same pipeline, with `eng` only;
  - the multi-page flow (**Add another page**, **Done**), `components/ProgressCard.svelte`, and error cards with **Try again** and **Discard**;
  - `components/DocumentView.svelte`: page images and a "Letter text" disclosure. Home lists read documents under "Letters" until Phase 4 turns them into items; the item page reuses DocumentView.

**Acceptance criteria:** AC2.1, AC2.2, AC2.3, AC2.4, AC2.5, and AC7.1 for `/ocr/*` (its headers, and no violation while OCR runs).

**Tests to add**
- `apps/web/src/lib/reading/text.test.ts`: page and line joining, spans, and the cut at 12,000 characters.
- `apps/web/src/lib/reading/pipeline.test.ts`: the size, page-count and type limits, with fake `File` objects (AC2.4's logic).
- `e2e/reading.spec.ts`: one test per criterion, AC2.1 to AC2.5. Each asserts text in the "Letter text" disclosure, uses the request recorder for the no-off-origin check, and watches the progress text reach 100 %.

**Verification (expected output)**
- `pnpm run fixtures`: lists 4 PDFs, 4 `.txt` files, 2 PNGs, the scanned PDF and 2 `.eml` files.
- `grep -c "IE29 AIBK 9311 5212 3456 78" fixtures/letters/brightwater-bill.txt`: `1`.
- `ls apps/web/public/ocr/core apps/web/public/ocr/lang`: the `tesseract-core*` files, `eng.traineddata.gz` and `deu.traineddata.gz`.
- `pnpm exec vitest run --project web`: all pass.
- `pnpm exec playwright test e2e/reading.spec.ts`: `5 passed`.

**Planned commits**
1. `test(fixtures): add fictional letters, mail and the fixture renderer`
2. `build(web): copy self-hosted OCR assets`
3. `feat(web): read images and PDFs on the device with page text and boxes`
4. `feat(web): add capture sheet, progress and reading errors`

**Files:** `fixtures/letters/*`, `fixtures/mail/*`, `scripts/make-fixtures.ts`, `scripts/copy-ocr-assets.ts`, `apps/web/public/sample/brightwater-bill.png`, `apps/web/src/lib/reading/*`, `apps/web/src/lib/db.ts`, `apps/web/src/components/{CaptureSheet,ProgressCard,DocumentView}.svelte`, `apps/web/src/routes/Home.svelte`, `apps/web/src/lib/strings.ts`, `e2e/reading.spec.ts`

---

## Phase 3 ∥ 2: extraction service, parsers and basic mode
**Goal:** `POST /api/extract` returns valid results from Gemini or the fixture model, within the per-device and global budgets. Core parses amounts, dates, IBANs and references, and runs basic mode.

**Tasks**
- [x] `packages/core`:
  - `schema.ts` (§5.1: types and `EXTRACTION_SCHEMA`) and `validate.ts` (`parseExtraction`);
  - `prompt.ts` (`SYSTEM_INSTRUCTION` and the user text) and `gemini.ts` (§5.2: build, parse and cost);
  - `civil-date.ts`, and `parse/amount.ts`, `parse/date.ts`, `parse/iban.ts` and `parse/reference.ts` (§5.4);
  - `basic.ts` (§5.6);
  - `test/letters.ts`: the §15.1 letter texts as constants, so this phase doesn't depend on Phase 2's files.
- [x] `apps/worker`:
  - `budget.ts` (§5.7);
  - `gemini-client.ts`: fetch with the timeout and one retry, through `deps.fetch`;
  - `fixture-model.ts`: imports `fixtures/model/*.json` and matches as in §15.1;
  - `extract.ts`: the route, validation, the §4.3 error mapping and refunds, and `log.event("extract.ok", { inputTokens, outputTokens, ms })`;
  - `ai` in `GET /api/status`, from the budget (§4.4);
  - the §9.5 guardrails for extraction.
- [x] `fixtures/model/*.json`: the five files in SPEC §15.1.
- [x] `scripts/gemini-smoke.ts`:
  - reads `GEMINI_API_KEY` from the environment;
  - sends `fixtures/letters/brightwater-bill.txt` if it exists, otherwise the bill constant from `packages/core/test/letters.ts`;
  - prints the result JSON, token usage and cost;
  - with `--record`, writes `fixtures/model/recorded/brightwater-bill.json` and prints each field that differs from the fixture.
- [x] `docs/adr/0004-extract-with-gemini-flash-lite-and-check-every-field.md`.
- [ ] Ask the human to run SPEC §13.1's Phase 3 step and paste the smoke output. If the request shape is rejected, apply the §5.2 fallback in this phase, or record it for the next session.

**Acceptance criteria:**
- AC3.1, AC3.2, AC3.3, AC3.4, AC3.5 (the server side), AC3.6 and AC3.7;
- AC4.3;
- AC7.7 (the extraction part).

**Tests to add**
- `packages/core/test/`:
  - `validate.test.ts`: every fixture result passes; missing required fields fail; field-level drops and cuts work;
  - `gemini.test.ts`: AC3.2's request shape and header, parsing that skips thought parts, each finish reason, and usage;
  - `parse/amount.test.ts`, `parse/date.test.ts`, `parse/iban.test.ts` and `parse/reference.test.ts`: the §5.4 tables (AC4.3);
  - `basic.test.ts`: AC3.7 on the bill, plus the German letter.
- `apps/worker/test/extract.test.ts`:
  - AC3.1 for each fixture letter;
  - AC3.3, with `usage_global` set just under the budget and a counting extractor;
  - AC3.4: the 21st call;
  - AC3.5: an injected `fetch` that answers 429, 500 twice, a timeout, `MAX_TOKENS` and bad JSON, with `MODEL_PROVIDER=gemini`;
  - AC3.6: spy on `console.log`, send text containing `MARKER-7f3a`, and assert the marker never appears and every line parses as a `log.event` record;
  - AC7.7: `ENVIRONMENT=production` with the fixture model returns 500.

**Verification (expected output)**
- `pnpm exec vitest run --project core -t "AC4.3"`: all table tests pass.
- `pnpm exec vitest run --project worker -t "AC3"`: all pass.
- `pnpm run check`: exits 0.
- From the human: `pnpm run gemini:smoke` prints amount `84.20` `EUR`, due date `2027-01-14`, IBAN `IE29AIBK93115212345678`, and a cost under $0.005.

**Planned commits**
1. `feat(core): add extraction schema, validator and Gemini request builder`
2. `feat(core): add amount, date, IBAN and reference parsers`
3. `feat(core): add basic-mode heuristics`
4. `feat(worker): add budget reservation and device quotas`
5. `feat(worker): add the extract endpoint with Gemini and fixture models`
6. `chore: add Gemini smoke script`
7. `docs(adr): record the extraction model and field checks`

**Files:** `packages/core/src/{schema,validate,prompt,gemini,civil-date,basic}.ts`, `packages/core/src/parse/*`, `packages/core/test/*`, `apps/worker/src/{budget,gemini-client,fixture-model,extract,status,env}.ts`, `apps/worker/test/extract.test.ts`, `fixtures/model/*.json`, `scripts/gemini-smoke.ts`, `docs/adr/0004-extract-with-gemini-flash-lite-and-check-every-field.md`

---

## Phase 4: checking, items and merging (the magic moment)
**Goal:** a letter becomes a checked item on Home. Every field is matched against the letter and highlighted, follow-up letters merge, changed bank details raise a warning, and the sample delivers the 30-second magic moment.

**Tasks**
- [x] `packages/core`:
  - `normalize.ts`: NFKC, lower case, whitespace runs, soft hyphens, and the offset map back to the original text;
  - `fuzzy.ts`: `findQuote` (§5.3, step 1);
  - `verify.ts`: `verifyField` (§5.3);
  - `items.ts`: `buildItems` (§5.5), with highlight boxes from spans (§6.5);
  - `dedupe.ts`: sender key, merge key, merging, and the IBAN warning (§5.5).
- [x] `apps/web/src/lib/flow.ts` turns a stored document into items:
  - The first own letter calls `ensureIdentity()` (AC1.2's trigger).
  - Private mode runs basic mode. Otherwise it calls `/api/extract` with the locale from settings, then `buildItems`.
  - On 503, 429, 502, a network error or offline, it runs basic mode, labels the document **Read on this device**, and adds it to the outbox.
  - The outbox retries on `online`, on focus and on start: at most once per 15 minutes per document, up to 5 attempts. A successful retry replaces basic fields with checked ones, keeping anything the user confirmed or edited.
  - It merges new items into IndexedDB (§5.5), and calls `navigator.storage.persist()` after the first item.
- [x] Run `pnpm run fixtures` again, so `src/sample/brightwater-bill.reading.json` exists. **Try a sample letter** OCRs the sample PNG and checks the saved reading against that text, without calling the API or creating an identity (mode `sample`, with the sample label from §10.3).
- [x] UI:
  - Home: the grouped list by local date (§10.1), computed by a pure `lib/groups.ts`, and `components/ItemCard.svelte`:
    - payee;
    - amount, with `Intl.NumberFormat` (currency style);
    - due date, as `Due ` followed by `Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short" })`;
    - status badge, and "{n} letters".
  - The AI-paused, offline and recovery-code banners (§10.3).
  - `routes/Item.svelte`, as in §10.1:
    - `components/FieldRow.svelte` with badge, reason, **Copy**, **Confirm** and **Edit**;
    - `components/PageViewer.svelte`: the page image with highlight boxes. Tapping a field scrolls to its box and pulses it; text documents show the quote excerpt;
    - the IBAN warning with **Dismiss**, history, letters, the summary, **Mark done** (which also deletes the item's `due-<itemId>-*` reminders on the server) and **Delete**, with a confirmation.
  - Copy formats: IBAN without spaces, reference as printed, amount as `84.20` (AC4.8).
  - **Settings → Reading:** OCR languages and **Private mode**.
- [x] `e2e/items.spec.ts`: §15.2 steps 1–7, 11 and 12, and AC4.9. For AC4.9, route `/api/extract` to return a result whose summary is `<img src=x onerror=alert(1)>`, and assert the literal text shows and no dialog opens.

**Acceptance criteria:**
- AC1.1, AC1.2 (the first-letter trigger), AC3.5 (the device side) and AC3.8;
- AC4.1, AC4.2, AC4.4, AC4.5, AC4.6, AC4.7, AC4.8 and AC4.9.

**Tests to add**
- `packages/core/test/`:
  - `fuzzy.test.ts`: AC4.2;
  - `verify.test.ts`: AC4.1, one row per outcome;
  - `items.test.ts`: every fixture result, checked against its own letter text, gives only `verified` fields, and boxes come from spans;
  - `dedupe.test.ts`: sender keys; the reminder merging into the bill with the date change and its history entry (AC4.5); the new-bank letter not merging, with the warning ending `5678` (AC4.6); a done item reopening on a payment reminder.
- `apps/web/src/lib/`:
  - `flow.test.ts`, with a fake API and fake IndexedDB: the success path; 503 → basic mode and the outbox (AC3.5); a retry that replaces fields but keeps confirmations; private mode making no API call (AC3.8); **Mark done** deleting the item's reminders on the server (AC4.7);
  - `groups.test.ts`: AC4.7's grouping by local date, the sort order, and Done;
  - `safety.test.ts`: `eslint.config.js` sets `svelte/no-at-html-tags` to `error` (AC4.9).
- `e2e/items.spec.ts`, as above: AC1.1 (the sample test records the time to the card and fails above 30 s), AC4.4, AC4.5, AC4.6, AC4.8 and AC4.9, plus AC3.5 and AC3.8 in the browser (§15.2 steps 1–7, 11 and 12).

**Verification (expected output)**
- `pnpm exec vitest run --project core -t "AC4"`: all pass.
- `pnpm exec playwright test e2e/items.spec.ts`: all pass. The log shows the sample's time to card, under 30 s.
- `pnpm run e2e`: every spec passes.

**Planned commits**
1. `feat(core): add text normalization and fuzzy quote search`
2. `feat(core): check fields against the letter`
3. `feat(core): build items with highlights, merging and IBAN warnings`
4. `feat(web): add the reading flow with basic-mode fallback and outbox`
5. `feat(web): add home list, item page, highlights and copy`
6. `feat(web): add the sample letter with a saved reading`
7. `feat(web): add private mode`

**Files:** `packages/core/src/{normalize,fuzzy,verify,items,dedupe}.ts`, `packages/core/test/*`, `apps/web/src/lib/{flow,groups,reminders,strings}.ts`, `apps/web/src/lib/*.test.ts`, `apps/web/src/sample/brightwater-bill.reading.json`, `apps/web/src/routes/{Home,Item,Settings}.svelte`, `apps/web/src/components/{ItemCard,FieldRow,PageViewer}.svelte`, `e2e/items.spec.ts`

---

## Phase 5: email intake
**Goal:** forwarding a bill to the device's private address turns it into an item. The server only ever holds sealed mail.

**Tasks**
- [x] `apps/worker`:
  - `intake.ts`: `POST /api/intake`, with the §4.5 token;
  - `email.ts`: the §4.5 handler. Check address, size and quota first, with the exact rejection reasons; cap the bytes while reading; seal with `packages/core/src/hpke.ts`; write to R2 and insert the `mail` row; send the new-mail push through `ctx.waitUntil`, at most once per 30 minutes;
  - `mail.ts`: `GET /api/mail`, `GET /api/mail/:id` and `DELETE /api/mail/:id`, each limited to the calling device's mail;
  - `cron.ts`: delete mail older than 30 days, row and object;
  - the §9.5 guardrail: intake needs `INTAKE_DOMAIN`.
- [x] `apps/web/src/lib/intake.ts`:
  - **Turn on** (`POST /api/intake`); show the address with **Copy** in Settings and in Home's empty state;
  - **Check mail**, plus an automatic check on start and on focus, at most once a minute;
  - import as in §4.5 step 3 and §6.5: postal-mime; attachments become documents; otherwise a text document through `DOMParser`, with newlines after block elements;
  - delete each message after import. Failures show an error card with **Try again** and **Discard**, which deletes it;
  - after a restore, the address shows and pending mail imports (AC1.6).
- [x] `scripts/send-mail.ts <file.eml> --to <address> [--from <address>] [--url http://127.0.0.1:8787]`: POSTs the file to `/cdn-cgi/local/email?from=<sender>&to=<recipient>` (wrangler 4.169's local endpoint), prints `accepted` or `rejected: <reason>`, and exits 0 or 1.
- [x] `e2e/intake.spec.ts`: §15.2 steps 8 and 13, and `send-mail` to an unknown address printing `rejected: Unknown address` (AC5.3).
- [ ] Ask the human to run SPEC §13.1's Phase 5 steps and give you the domain. Set `INTAKE_DOMAIN` in `wrangler.jsonc`, run `pnpm --filter @unpile/worker run types`, replace every `<domain>` in the docs, and commit `chore(worker): set the intake domain`.

**Acceptance criteria:** AC1.6, AC5.1, AC5.2, AC5.3, AC5.4, AC5.5 and AC5.6.

**Tests to add**
- `apps/worker/test/`:
  - `intake.test.ts`: AC5.1;
  - `email.test.ts`: calls the app's `email` handler with a fake `ForwardableEmailMessage` (the raw bytes as a stream, `rawSize`, `to`, and a `setReject` spy) carrying a small MIME message the test builds:
    - AC5.2: the R2 object starts with `0x01` and contains neither `Lakeside` nor `%PDF`, and opening it with the device's key pair returns the original bytes;
    - AC5.3: every rejection reason;
    - AC5.6: one push, then none within 30 minutes, with an injected `fetch` and clock;
  - `mail.test.ts`: list, download and delete; another device gets 404;
  - `cron.test.ts`: AC5.5.
- `apps/web/src/lib/intake.test.ts`: attachments become documents; HTML-only mail becomes a text document with line breaks (AC5.4); a failed import leaves the message on the server.
- `e2e/intake.spec.ts`, as above: AC5.1 and AC5.2 (step 8), AC1.6 and AC5.4 (step 13), and AC5.3.

**Verification (expected output)**
- `pnpm exec vitest run --project worker -t "AC5"`: all pass.
- With `node scripts/worker-dev.ts` running in the background: `pnpm run send-mail fixtures/mail/lakeside-invoice.eml --to nobody0000@in.unpile.test; echo "exit=$?"` prints `rejected: Unknown address`, then `exit=1`.
- `pnpm exec playwright test e2e/intake.spec.ts`: all pass.
- From the human, after deploying: a real PDF bill forwarded to the address becomes an item after **Check mail**.

**Planned commits**
1. `feat(worker): add intake addresses and the sealed email handler`
2. `feat(worker): add mail listing, download, deletion and expiry`
3. `feat(web): import forwarded mail on the device`
4. `chore: add local send-mail script`
5. `chore(worker): set the intake domain`

**Files:** `apps/worker/src/{intake,email,mail,cron,env}.ts`, `apps/worker/test/*`, `apps/worker/wrangler.jsonc`, `apps/worker/worker-configuration.d.ts`, `apps/web/src/lib/{intake,flow}.ts`, `apps/web/src/lib/intake.test.ts`, `apps/web/src/routes/{Home,Settings}.svelte`, `apps/web/src/components/PageViewer.svelte`, `scripts/send-mail.ts`, `e2e/intake.spec.ts`

---

## Phase 6: reminders, calendar, digest and settings
**Goal:** every item with a due date can remind the user, by push or calendar. The weekly digest covers the week ahead. Settings covers backup, restore, deletion and privacy.

**Tasks**
- [x] `packages/core`: `ics.ts` (§7.5), and `digest.ts` (ISO weeks and per-week payloads, §7.4).
- [x] `apps/web/src/lib/reminders.ts`:
  - due reminders (§7.4): presets, automatic reminders, IDs and payloads;
  - delete them when the item is done, dismissed or deleted, and recreate them when its due date changes;
  - digest sync for the next 4 weeks;
  - re-encrypt and re-upload when the subscription changes (§7.1).
- [x] `components/ReminderSheet.svelte`: **3 days before**, **1 day before**, **On the day**, **Pick a date and time**, and **Add to calendar** (downloads the `.ics`). When push isn't available (not configured on the server, not installed on iOS, or permission denied), the sheet offers only **Add to calendar** and says why.
- [x] Settings, complete as in §10.1:
  - reminder days, **Remind me automatically**, and the digest setting;
  - the restore link;
  - **Export** and **Import** (`lib/backup.ts`, §4.6);
  - storage, from `navigator.storage.estimate()` and `persisted()`;
  - AI status, from `/api/status`;
  - **Delete everything**: after a confirmation, call `DELETE /api/devices/me` when registered, then clear IndexedDB, unsubscribe from push, and return to the empty state;
  - About.
- [x] `apps/worker`: `DELETE /api/devices/me` deletes the device's rows in every table and its R2 objects under `mail/<deviceId>/`.
- [x] `routes/Privacy.svelte` and `PRIVACY.md` (§9.6), linked from Settings. `SECURITY.md`: how to report a problem, what's in scope, and when to expect an answer.
- [x] e2e:
  - `reminders.spec.ts`: §15.2 steps 9 and 10. Then the digest: with the Lakeside and new-bank items and the digest on, `testReminders()` lists `digest-2027-W01` with `sendAt` `1798999200` (Sunday 2027-01-03, 18:00 in Dublin) and no digest for 2026-W52 or 2026-W53. Decrypted with the stub's private key, its title is `This week: 2 things due`; after **Mark done** on Lakeside, it's re-uploaded as `This week: 1 thing due` (AC6.7);
  - `settings.spec.ts`:
    - §15.2 step 14;
    - AC7.3: export, delete everything, restore with the code, import, and the items are back. Then, in a new context restored with the §9.2 test code, importing the file shows `This backup belongs to a different recovery code.`;
    - AC7.4: the privacy page shows all nine §9.6 points.

**Acceptance criteria:** AC6.5, AC6.6, AC6.7, AC7.2, AC7.3 and AC7.4.

**Tests to add**
- `packages/core/test/`:
  - `ics.test.ts`: AC6.6 against the golden file, plus folding of a long UTF-8 summary and escaping;
  - `digest.test.ts`: week selection, skipped empty or past weeks, singular and plural titles, and send times for both settings.
- `apps/web/src/lib/`:
  - `reminders.test.ts`: IDs; send times in Europe/Dublin; deletion when done; re-encryption when the subscription changes;
  - `backup.test.ts`: a round trip, the header bytes, and the wrong-key error.
- `apps/worker/test/devices.test.ts`: AC7.2's server side. Deleting removes every row and object, and the old keys then get 401.
- `e2e/reminders.spec.ts` (AC6.5, AC6.6 and AC6.7) and `e2e/settings.spec.ts` (AC7.2, AC7.3 and AC7.4), as above.

**Verification (expected output)**
- `pnpm exec vitest run -t "AC6"`: all pass.
- `pnpm exec playwright test e2e/reminders.spec.ts e2e/settings.spec.ts`: all pass.
- `pnpm run e2e`: every spec passes.

**Planned commits**
1. `feat(core): add calendar files and weekly digest planning`
2. `feat(web): add due reminders, the reminder sheet and calendar export`
3. `feat(web): add the weekly digest`
4. `feat(worker): delete a device and all its data`
5. `feat(web): complete settings with backup, restore and delete everything`
6. `docs: add the privacy page, PRIVACY.md and SECURITY.md`

**Files:** `packages/core/src/{ics,digest}.ts`, `packages/core/test/*`, `packages/core/test/golden/brightwater.ics`, `apps/web/src/lib/{reminders,backup,push}.ts`, `apps/web/src/lib/*.test.ts`, `apps/web/src/components/ReminderSheet.svelte`, `apps/web/src/routes/{Item,Settings,Privacy}.svelte`, `apps/worker/src/devices.ts`, `apps/worker/test/devices.test.ts`, `PRIVACY.md`, `SECURITY.md`, `e2e/reminders.spec.ts`, `e2e/settings.spec.ts`

---

## Phase 7: hardening, README, launch kit, release
**Goal:** v1.0.0 is deployed, documented and ready for the Jan 5 launch. The full §15.2 scenario passes in CI, the app is accessible and works offline, and the README, demo script and launch posts are ready.

**Tasks**
- [x] Hardening. Commit each fix as a `fix:` commit with a regression test:
  - run the SPEC §9.3 greps, and ask the reviewer to audit all of `apps/` and `packages/` against SPEC §9;
  - check every screen's empty, loading and error states against §10.2;
  - make sure no spec records a CSP violation (AC7.1);
  - lazy-load the OCR and PDF modules, so the first load stays small. Report the `dist` sizes in the PR.
- [x] `e2e/main-flow.spec.ts` (all 14 steps of §15.2), `e2e/a11y.spec.ts` (AC7.5, using `@axe-core/playwright` on Home empty and with items, Item, Settings and Privacy) and `e2e/offline.spec.ts`. The offline spec covers AC7.6: load the app, go offline with `context.setOffline(true)`, reload, see the items, add a photo (basic mode plus outbox), go back online, and watch the extraction complete.
- [x] `e2e/demo.spec.ts`: skipped unless `RECORD_DEMO=1`. It records the sample flow as video at the Pixel 7 size, into `docs/media/demo.webm`.
- [ ] Ask the human to record the demo:
  1. `RECORD_DEMO=1 pnpm exec playwright test e2e/demo.spec.ts`.
  2. `ffmpeg -i docs/media/demo.webm -vf "fps=12,scale=420:-1:flags=lanczos" -loop 0 docs/media/demo.gif`.
  3. Film the phone video for the posts separately.
- [x] `NOTICE`: list each bundled third-party asset and its license, from `pnpm licenses list --prod`: tesseract.js, tesseract.js-core, the language data, pdf.js, postal-mime, idb, `@hpke/core`, `@noble/*` and Workbox.
- [x] README:
  - the name, a one-line pitch, the GIF (`docs/media/demo.gif`) and the live link (`https://<domain>`);
  - installing on Android, iPhone (Home Screen) and Linux desktop;
  - how it works: the §11.1 Mermaid diagram, and how checking works (quotes, highlights, statuses);
  - a privacy summary, with a link to `PRIVACY.md`;
  - limits and costs (§5.7, §13.3);
  - a self-hosting guide (§13.1, condensed), and a developer quickstart (`pnpm install && pnpm dev`; the sample works with no keys);
  - the roadmap (§3.3), contributing and the license.
- [x] Launch kit in `docs/launch/`:
  - `demo-script.md`: a 30-second shot list. Open the link, try the sample, tap the IBAN and see its highlight, copy it, set a reminder; then a real letter on a phone;
  - `x-thread.md`: 6–8 posts. The hook, the problem, the GIF, how checking works, the privacy architecture, open source and self-hosting, the link;
  - `linkedin.md`, `show-hn.md` (a title and the first comment) and `reddit-selfhosted.md`;
  - `release-notes.md`, for v1.0.0.
- [x] Set `VERSION` in `packages/core/src/version.ts` and the root `package.json` version to `1.0.0`. In CHANGELOG, rename `Unreleased` to `1.0.0 - 2026-12-21`.
- [ ] Release, after the human merges this PR (a short follow-up session):
  1. The human deploys (§13.2) and runs §15.3 on the deployed app.
  2. On an up-to-date main: `git tag -a v1.0.0 -m "v1.0.0"` and `git push origin v1.0.0`.
  3. `gh release create v1.0.0 --title "Unpile 1.0.0" --notes-file docs/launch/release-notes.md`. The human approves the command.

**Acceptance criteria**
- AC7.1 across the whole suite, AC7.5 and AC7.6.
- `e2e/main-flow.spec.ts` passes in CI.
- The README renders on GitHub with the GIF and the diagram.
- The v1.0.0 tag and GitHub release exist.
- On the deployed app, §15.3 passes, including the sample card within 30 s on a fresh browser profile.

**Tests to add**
- `e2e/main-flow.spec.ts` (all of §15.2), `e2e/a11y.spec.ts` (AC7.5) and `e2e/offline.spec.ts` (AC7.6).
- A regression test with every hardening fix.

**Verification (expected output)**
- `pnpm run check && pnpm run e2e`: all pass.
- `pnpm exec playwright test e2e/main-flow.spec.ts e2e/a11y.spec.ts e2e/offline.spec.ts`: all pass.
- `pnpm run build`, then `gzip -c` on the entry chunk in `apps/web/dist/assets/` piped to `wc -c`: under 122,880 bytes (120 KiB). The PR lists the five largest assets.
- `curl -s https://<domain>/api/health`: `{"ok":true,"version":"1.0.0"}`.
- `gh release view v1.0.0`: shows the release and its notes.

**Planned commits** (after any `fix:` commits)
1. `test(e2e): add the main flow, accessibility and offline specs`
2. `perf(web): lazy-load OCR and PDF reading`
3. `test(e2e): add the demo recording spec`
4. `docs: write the v1 README with demo, diagram and self-hosting guide`
5. `docs: add launch drafts and the demo script`
6. `docs: add NOTICE for bundled third-party assets`
7. `chore: release 1.0.0`

**Files:** `e2e/{main-flow,a11y,offline,demo}.spec.ts`, `apps/web/src/**` (lazy loading and fixes), `README.md`, `NOTICE`, `docs/launch/*`, `docs/media/*`, `packages/core/src/version.ts`, `package.json`, `CHANGELOG.md`, plus any files the fixes touch
