# Progress log

Append one entry per session, newest at the bottom. Keep each entry short and factual.

## Template

### YYYY-MM-DD — Phase N: title — session K
- **Done:** what was completed, with commit hashes.
- **Verification:** commands run, and whether they passed.
- **Decisions and why:** anything decided that isn't already in SPEC or an ADR.
- **Deviations from the spec:** what differs, and why.
- **Open issues:** bugs, risks or questions for the human.
- **Usage:** whether the session ended because of plan limits.
- **Exact next step:** the first thing the next session should do.

## Log

### 2026-12-02 — Phase 0: repo, workspace, tooling, CI — session 1
- **Done:** decisions recorded on main (`ad027d7`). Branch `phase-0-scaffold`: workspace, configs, `@unpile/core` base64url and version, Worker health/config with errors, event log and the D1 schema, the app shell with the empty state, PWA manifest, service worker, security headers and icons, the local Worker script, e2e fixtures and smoke spec, CI, docs and ADR 0002 (`3628cca`..`e1f6617`).
- **Verification:** `pnpm install --frozen-lockfile` clean; `pnpm run check` exits 0 (projects core, web, worker; 14 tests); `pnpm run build` writes `index.html`, `sw.js` and `manifest.webmanifest`; `pnpm run e2e` 3 passed, 0 failed.
- **Decisions and why:** SPEC §14 defaults taken (Unpile, `nahoomg`, en+de, default caps, MIT, push rule). No domain yet, so `<domain>` stays until Phase 5.
- **Deviations from the spec:**
  - Local Node is 24.22.3 (nvm default), not 26; `engines` allows `>=24` and CI uses `.nvmrc` 26.
  - `@cloudflare/vitest-plugin` is `^1.10.1`: 1.10.2 (published 2026-12-01) fails pnpm 12's minimum release age, so per §12.1 the previous release is used. `wrangler` resolves to 4.169.1 for the same reason, so there is one workerd (1.20261127.1).
  - `pnpm-workspace.yaml` also sets `tesseract.js: false` in `allowBuilds`; its postinstall only prints a donation message, and pnpm 12 fails installs with unreviewed build scripts.
  - `apps/worker/vitest.config.ts` resolves `migrations` from the config file's URL: `readD1Migrations("./migrations")` resolved from the repo root when the root Vitest config runs.
  - `eslint.config.js` gives `apps/web/src/sw.ts` and `packages/core/test/**` an explicit `project` (their tsconfigs aren't the nearest `tsconfig.json`, so the project service couldn't find them).
  - `vite.config.ts` precaches `*.mjs`, `*.svg`, `*.png` and the manifest too (`globPatterns`), so the PDF worker and icons work offline.
  - Planned commits 1–4 aren't individually green: the workspace passes `check` only once all three packages exist (commit 5). The web commit came before the e2e commit, because the smoke test needs the app.
  - Playwright's Chromium installed without `--with-deps` (the system libraries were already present), so the human didn't need sudo.
- **Open issues:** GitHub isn't set up yet. Creating the public repo, pushing, the merge-commit-only setting, CI on a PR and branch protection wait for the human's go-ahead.
- **Usage:** not limited.
- **Exact next step:** Phase 1 on `phase-1-identity` (stacked on `phase-0-scaffold` until the repo exists).

### 2026-12-02 — Phase 1: identity, signed API and the push spike — session 1
- **Done:** core Crockford base32, recovery codes, key derivation, request signing, API validators, RFC 8291 encryption, VAPID and HPKE sealing (`d7b4b96`..`db13dd2`); Worker registration with Turnstile, signed auth, status, push, reminders, cron sender and test routes (`93ad729`); web IndexedDB store, identity, signed API client, notification settings, test reminder, service-worker push handling and restore (`c4a8227`, `11ac001`); VAPID key script and ADR 0003.
- **Verification:** `pnpm exec vitest run --project core` passes, including AC1.3, AC1.4 (the §9.2 vector) and AC6.1 (the RFC 8291 Appendix A vector, plus `http_ece` decryption); `--project worker` passes AC1.2 (server side), AC1.5, AC6.3, AC6.4 and AC7.7 for registration and push; `pnpm run vapid-keys` prints an 87-character key starting with `B` and a JWK line; `pnpm exec playwright test e2e/notifications.spec.ts` 2 passed; `pnpm run check` exits 0 (65 tests).
- **Decisions and why:**
  - `push.state` `expired` is stored without a schema change: a 404/410 clears `push_endpoint` but keeps `newmail_payload`, while `DELETE /api/push` clears both.
  - `DELETE /api/push` also deletes the device's reminders, because they can't be delivered.
  - The test notification's send time uses the server-time offset (it's relative); due reminders use local time.
  - The app reads notification permission from the Permissions API first. Headless Chromium reports `Notification.permission` as `denied` even when granted, and real browsers agree with the Permissions API.
  - The review ran inline (invariant greps and a read-through) rather than as a subagent.
- **Deviations from the spec:** planned worker commits 4 and 5 are one commit (`93ad729`), because the auth tests use the reminder routes. `http_ece` is also a root devDependency, for decrypting stub-push payloads in e2e.
- **Open issues:** the human steps in SPEC §13.1 (Cloudflare, VAPID secret, Turnstile, contact address) and the AC6.8 phone test are pending, so `chore(worker): set production database and public keys` isn't made yet.
- **Usage:** not limited.
- **Exact next step:** Phases 2 and 3 on `phase-2-reading` and `phase-3-extraction`.

### 2026-12-02 — Phase 2: capture and on-device reading — session 1
- **Done:** fictional letters, mail and the fixture renderer; on-device reading of photos (EXIF orientation, ≤2,000 px, JPEG pages) and PDFs (pdf.js text with item boxes, OCR when a page has no text layer, 1,240 px page renders); self-hosted tesseract.js OCR with word boxes; text assembly with spans and the 12,000-character cut; the capture sheet with multi-page photos, the progress card, error cards with **Try again** and **Discard**, and the letters list with page images and a "Letter text" disclosure.
- **Verification:** `pnpm run fixtures` writes 4 PDFs, 4 `.txt`, 2 PNGs, the scanned PDF and 2 `.eml`; `grep -c "IE29 AIBK 9311 5212 3456 78" fixtures/letters/brightwater-bill.txt` is `1`; `ls apps/web/public/ocr/core apps/web/public/ocr/lang` lists the `tesseract-core*` files and both language files; `pnpm exec vitest run --project web` passes; `pnpm exec playwright test e2e/reading.spec.ts` 6 passed (AC2.1–AC2.5 and the `/ocr/*` headers); `pnpm run check` exits 0 (74 tests); `pnpm run e2e` 11 passed.
- **Decisions and why:**
  - pdf.js 6 removed `convertToViewportRectangle` and `isEvalSupported`; item boxes convert both corners with `convertToViewportPoint`.
  - Items on one PDF line join with a space only when there's a horizontal gap, so split runs don't gain spaces inside words.
  - A corrupt PDF shows its own message ("Unpile couldn't open this PDF.").
  - The empty state shows the three capture buttons (SPEC §10.2); they share the sheet's file inputs through `lib/capture.ts`.
- **Deviations from the spec:** planned commit 2 (`build(web): copy self-hosted OCR assets`) has no changes, because Phase 0 already added `scripts/copy-ocr-assets.ts`.
- **Open issues:** none.
- **Usage:** not limited.
- **Exact next step:** Phase 3 on `phase-3-extraction`.

### 2026-12-02 — Phase 3: extraction service, parsers and basic mode — session 1
- **Done:** core extraction schema, `parseExtraction`, prompt and Gemini request/response (`864d81c`); `CivilDate` and the amount, date, IBAN and reference parsers (`bf6c218`); basic mode (`18effc1`); Worker budget reservations with device quotas (`ece3974`); `POST /api/extract` with the Gemini client, the fixture model, error mapping with refunds and `extract.ok` events (`190f70b`); the smoke script and ADR 0004.
- **Verification:** `pnpm exec vitest run --project core -t "AC4.3"` passes every §5.4 table row; `pnpm exec vitest run --project worker -t "AC3"` passes AC3.1–AC3.6; AC3.7 passes in core; AC7.7's extraction part passes; `pnpm run check` exits 0 (165 tests).
- **Decisions and why:**
  - With `MODEL_PROVIDER=gemini` and no key, extraction answers `misconfigured` in every environment, not only production.
  - A non-429 4xx from Gemini maps to `model_unavailable` (logged with its status), because §4.3 has no code for it and the app falls back to basic mode either way.
  - A refund also gives back the global `docs` count taken with the reservation.
  - `parseExtraction` drops an action without a title, as well as unknown kinds.
  - Basic mode uses only unambiguous dates, and needs a digit in a reference token.
- **Deviations from the spec:** `Deps` gained an optional `geminiTimeoutMs`, so the timeout test runs in 50 ms. `test/budget.test.ts` was added so the budget commit carries its own tests.
- **Open issues:** the human runs `pnpm run gemini:smoke` (SPEC §13.1) once billing is on; if the API rejects `responseFormat`, apply the §5.2 fallback. Claude's shell is denied any command that names the smoke script, by design.
- **Usage:** not limited.
- **Exact next step:** Phase 4 on `phase-4-items`.

### 2026-12-02 — Phase 4: checking, items and merging — session 1
- **Done:** core normalization with an offset map, `findQuote` (Sellers' approximate matching) and `verifyField` (`adf2e03`); `buildItems` with highlight boxes, sender and merge keys, merging and the IBAN warning (`b926dfa`); the web reading flow with basic-mode fallback, outbox retries, Mark done and Delete, Home's grouped list, the item page with field rows, Copy, Confirm, Edit, highlights and history, the banners, and the sample's saved reading (`7aa92aa`); Settings → Reading with OCR languages and private mode (`b0e79ed`).
- **Verification:** `pnpm exec vitest run --project core -t "AC4"` passes AC4.1–AC4.3, AC4.5 and AC4.6; web unit tests pass AC1.2's trigger, AC3.5, AC3.8, AC4.7, AC4.8 and AC4.9; `pnpm exec playwright test e2e/items.spec.ts` 4 passed, with the sample's time to card at 2.0 s (AC1.1); `pnpm run e2e` 15 passed; `pnpm run check` exits 0 (210 tests).
- **Decisions and why:**
  - "This week" is today and the six days after it.
  - The item page shows the payee in its header and the four payable fields as rows, so the sample shows exactly four "Found in the letter" badges (§15.2 step 3). An unchecked payee gets its own "Please check" badge.
  - Due dates on cards drop commas from `Intl.DateTimeFormat`, because Chromium's en-IE writes "Thu, 14 Jan" and the spec expects "Due Thu 14 Jan".
  - The IBAN warning compares against earlier items whose IBAN is verified, confirmed or edited, so an OCR misread can't raise a false alarm.
  - Every API failure falls back to basic mode; only retryable ones (budget, quota, model errors, network, offline) go to the outbox. A letter whose reading produced no text fails with "Unpile couldn't read this letter." and creates nothing.
  - E2E tests that provoke an API error on purpose list the URL in `watch.expectedHttpErrors`, because Chromium logs "Failed to load resource" for every error response.
- **Deviations from the spec:** planned web commits 4–6 are one commit (`7aa92aa`), because the flow, the screens and the sample's saved reading only compile together; `DocumentView` now shows only the "Letter text" disclosure, and the page viewer shows the images.
- **Open issues:** none.
- **Usage:** not limited.
- **Exact next step:** Phase 5 on `phase-5-intake`.

### 2026-12-02 — Phase 5: email intake — session 1
- **Done:** Worker intake addresses and the `email()` handler that checks address, size and quota before reading, reads the one-shot stream once with a 15 MiB cap, HPKE-seals it and stores only ciphertext, then sends the device's own new-mail push at most every 30 minutes (`27e5e10`'s parent); mail listing, download, deletion and 30-day expiry (`27e5e10`); device-side import with postal-mime, attachments as documents, HTML-only mail through an inert `DOMParser`, error cards with **Try again** and **Discard**, the Settings email section, **Check mail** and automatic checks, and import after a restore (`9faa03c`); `scripts/send-mail.ts` (`b53d7e7`).
- **Verification:** `pnpm exec vitest run --project worker -t "AC5"` passes AC5.1, AC5.2, AC5.3, AC5.5 and AC5.6; web unit tests pass AC5.4 and the failed-import case; with `node scripts/worker-dev.ts` running, `pnpm run send-mail fixtures/mail/lakeside-invoice.eml --to nobody0000@in.unpile.test` printed `rejected: Unknown address` and exited 1; `pnpm exec playwright test e2e/intake.spec.ts` 3 passed (§15.2 steps 8 and 13, AC5.3); `pnpm run check` exits 0 (224 tests); `pnpm run e2e` 18 passed.
- **Decisions and why:**
  - The importer removes `script`, `style`, `noscript`, `template`, `svg` and `math` before reading `textContent`; otherwise script source would leak into the letter text.
  - Mail sizes are the sealed sizes, which is what the 200 MiB pending limit measures.
  - A 404/410 on the new-mail push clears the endpoint, as the cron does.
  - `happy-dom` is a web devDependency, so the `DOMParser` path is unit-tested in Node.
- **Deviations from the spec:** wrangler 4.169 serves local email at `/cdn-cgi/local/email`, not `/cdn-cgi/handler/email`; `send-mail.ts`, CLAUDE.md, SPEC and PLAN now say so.
- **Open issues:** `chore(worker): set the intake domain` waits for the human to buy a domain and set up Email Routing (SPEC §13.1, Phase 5).
- **Usage:** not limited.
- **Exact next step:** Phase 6 on `phase-6-reminders`.

### 2026-12-02 — Phase 6: reminders, calendar, digest and settings — session 1
- **Done:** core `buildIcs` with a golden file, and digest planning (`7c93697`); due reminders at 09:00 local time, the Remind me sheet, calendar export and the weekly digest, kept in step by one sync (`b5888fd`); `DELETE /api/devices/me` (`760294b`); the item screen fix (`8182c59`); complete Settings with backup export/import, storage, AI status, Delete everything and About (`5047b4f`); the privacy page, PRIVACY.md and SECURITY.md (`20ed046`).
- **Verification:** `pnpm exec vitest run -t "AC6"` passes AC6.1–AC6.4, AC6.6 and AC6.7; web unit tests cover reminder IDs, Dublin send times, deletion when done, re-encryption, and backups (AC7.3); worker tests pass AC7.2's server side; `pnpm exec playwright test e2e/reminders.spec.ts e2e/settings.spec.ts` 5 passed (§15.2 steps 9, 10, 14, AC6.5, AC6.7, AC7.2, AC7.3, AC7.4); `pnpm run check` exits 0 (245 tests); `pnpm run e2e` 23 passed.
- **Decisions and why:**
  - One `syncReminders()` computes the wanted set (automatic due reminders, kept manual ones, digests) and uploads, replaces or deletes the difference; it runs whenever items or reminder settings change.
  - Reminders know their source (`auto`, `manual`, `digest`, `test`); a manual "N days before" moves with the due date, and a picked time keeps its time.
  - N = 1 reads "Due tomorrow: …", because "Due in 1 days" is wrong; N = 0 uses urgency `high`.
  - Calendar summaries show amounts as "€84.20" with a small symbol table in core, so the file doesn't depend on the device's locale.
  - The import message is "Backup restored." rather than counts, to avoid "1 items".
  - The privacy page's ninth point names nahom and GitHub issues as the contact until the domain exists; `hello@<domain>` replaces it in the domain step.
- **Bugs found and fixed:** the `;` escape in `.ics` text lost its backslash (caught by the escaping test); the item screen stored a Svelte proxy in IndexedDB, so **Mark done** failed (caught by the reminders spec).
- **Deviations from the spec:** planned commits 2 and 3 (due reminders, digest) are one commit, because one sync handles both. `.gitattributes` keeps `*.ics` and `*.eml` byte-exact.
- **Open issues:** none beyond the human steps already listed.
- **Usage:** not limited.
- **Exact next step:** Phase 7 on `phase-7-release`.

### 2026-12-02 — Phase 7: hardening, README, launch kit, release — session 1
- **Done:** lazy-loaded mail parsing (`5410d95`); offline letters retry as soon as the device is back online (`38f6dc3`); the main-flow, accessibility and offline specs (`c006bc3`); the demo recording spec with `docs/media/demo.webm` and two README screenshots (`4fca98c`); NOTICE (`dae4cd0`); the v1 README (`da7c2c5`); launch drafts and the demo script (`43929e4`); version 1.0.0 and the changelog (`e12a909`); strings moved out of the service worker (`bc7c6de`).
- **Verification:** SPEC §9.3 greps find nothing; `pnpm run check` exits 0 (247 tests); `pnpm run e2e` 26 passed, 1 skipped (the opt-in demo recorder), including all 14 §15.2 steps in `e2e/main-flow.spec.ts`, AC7.5 (axe) and AC7.6 (offline); `pnpm run build` writes an entry chunk of 79,618 bytes gzipped (budget 122,880). The five largest assets: `pdf.worker.min.mjs` 1.27 MB (lazy), `pdf.js` 444 KB (lazy), the entry `index.js` 233 KB (80 KB gzipped), `postal-mime.js` 86 KB (lazy), `src.js` (tesseract.js) 17 KB (lazy).
- **Decisions and why:**
  - The README shows two screenshots, and the GIF line is commented out until the GIF exists: Playwright's bundled ffmpeg can't write GIFs, and this machine has no system ffmpeg.
  - The changelog uses the planned release date, 2026-12-21; change it if the tag lands on another day.
  - The review ran inline (invariant greps, boundaries, outbound requests, strings); the `reviewer` subagent hasn't audited the repo yet.
- **Deviations from the spec:** planned commit 2 is `perf(web): lazy-load mail parsing`, because OCR, pdf.js and image decoding were already lazy since Phase 2.
- **Open issues (all human steps):**
  - GitHub: create `nahoomg/unpile`, push, set merge-commit-only, open the phase PRs, protect `main` once CI has run (Phase 0).
  - Cloudflare, VAPID, Turnstile and the contact address (SPEC §13.1, Phase 1), then `chore(worker): set production database and public keys`.
  - The AC6.8 phone test on Android, a Linux desktop browser and iOS.
  - Gemini billing and `pnpm run gemini:smoke` (Phase 3).
  - A domain and Email Routing (Phase 5), then `chore(worker): set the intake domain`, replacing `<domain>` in the docs and the privacy contact.
  - The demo GIF (`docs/launch/demo-script.md`), deploy, §15.3 on real devices, then tag v1.0.0 and the GitHub release.
- **Usage:** not limited.
- **Exact next step:** publish the repo and open the phase PRs, then the human's §13.1 setup.
