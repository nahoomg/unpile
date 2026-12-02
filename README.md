# Unpile

**Snap a letter or forward a bill, and Unpile tells you what it wants and when, with every detail checked against the letter itself.**

Unpile is a free, open-source app for the paper mail and bills that pile up: it reads each letter on your phone, pulls out what you need to do (pay, attend, reply), and shows you exactly where in the letter every amount, date, IBAN and reference came from. Then it reminds you before things are due.

<p>
  <img src="docs/media/home.png" alt="Home, with the sample electricity bill as a checked item: Brightwater Utilities Ltd, €84.20, due Thu 14 Jan" width="280">
  &nbsp;
  <img src="docs/media/highlight.png" alt="The item page, with the IBAN highlighted on the photographed letter" width="280">
</p>

<!-- After recording the demo GIF (see docs/launch/demo-script.md), add: ![Unpile in 30 seconds](docs/media/demo.gif) -->

**Try it:** open the app and tap **Try a sample letter**. No sign-up, no account, and the sample works offline.

## Why Unpile

- **Checked, not trusted.** AI reads the letter, but every field must match a verbatim quote from the letter's own text before it says **✓ Found in the letter**. Tap a field and the page scrolls to the highlighted words. Anything that doesn't match says **⚠ Please check**.
- **Private by design.** Letters are read on your device. The server never stores letter content in plaintext: forwarded email is encrypted to your device on arrival, and reminders are encrypted on your device before upload. See [PRIVACY.md](PRIVACY.md).
- **Catches the classic scam.** If a sender suddenly asks you to pay a different bank account, Unpile warns you before you pay.
- **Merges follow-ups.** A payment reminder for the same invoice joins the original item, with the new due date and a history entry.
- **Works everywhere.** An installable web app for Android, iPhone and desktop. No app store, no account.

## Install

| Device | How |
|---|---|
| **Android** (Chrome) | Open the app, then tap **Install** in the address-bar menu (or **Add to Home screen**). |
| **iPhone** (iOS 16.4 or later) | Open the app in Safari, tap **Share → Add to Home Screen**, then open Unpile from your Home Screen. Install before you start: Home Screen apps keep their own storage, and iOS only delivers reminders to Home Screen apps. |
| **Linux, Windows or macOS** | Chrome or Edge: the install icon in the address bar. Firefox works in a normal tab. |

## How it works

```mermaid
flowchart LR
  subgraph Device["Phone or desktop browser (PWA)"]
    UI["Svelte UI"] --> Lib["src/lib: reading, flow, push"]
    Lib --> IDB[("IndexedDB: letters, items, keys")]
    Lib --> OCR["pdf.js and Tesseract.js, on the device"]
    SW["Service worker: offline cache, push"]
  end
  subgraph CF["Cloudflare"]
    W["Worker: /api, email(), scheduled()"]
    D1[("D1: devices, usage, reminders, intake")]
    R2[("R2: sealed mail")]
    ER["Email Routing, catch-all"]
  end
  Lib -- "signed HTTPS; text for extraction" --> W
  W -- "text only" --> G["Gemini 3.5 Flash-Lite, paid tier"]
  ER --> W
  W --> D1
  W --> R2
  W -- "encrypted payload and VAPID" --> PS["Push services"]
  PS --> SW
```

1. **Read.** A photo goes through Tesseract.js OCR in your browser; a PDF's text comes from pdf.js (with OCR for scanned pages); a forwarded email is opened on your device. Images never leave the device.
2. **Extract.** The letter's text goes to Gemini 3.5 Flash-Lite through Unpile's Worker, which asks for structured JSON in which every field carries the exact quote it came from. With AI off, paused or offline, on-device rules read the letter instead (marked **Read on this device**).
3. **Check.** For each field Unpile finds the quote in the letter (allowing a few OCR errors), re-reads the value from the letter's own characters at that spot (never from the model's copy), and checks that it's sane: an IBAN's checksum, an amount's currency, a date's range. Only then is the field **✓ Found in the letter**.
4. **Remind.** Reminders at 09:00 before the due date, a weekly digest, or a calendar file. Notifications are encrypted on your device for your own push subscription.

| Status | Meaning |
|---|---|
| ✓ Found in the letter | The quote is in the letter and the value matches it. |
| ⚠ Please check | The quote wasn't found, the value didn't match, the date could be read two ways, the IBAN fails its checksum, or the value looks unusual. |
| Suggested | Found by the on-device rules; check it. |
| Confirmed by you / Edited by you | You confirmed or corrected it. |

## Privacy in short

Your letters, photos, items and recovery code stay on your device. The server holds public keys, a push endpoint, encrypted mail for up to 30 days, encrypted reminders until they're sent, and daily counts; its logs hold only counts and statuses. The text of letters you read with AI passes through to Google's Gemini API on a paid plan (Google doesn't train on it), and **Private mode** turns that off. There are no accounts, ads, analytics or trackers. Read the full [PRIVACY.md](PRIVACY.md), and report security problems as described in [SECURITY.md](SECURITY.md).

## Limits and costs

- Up to 10 pages and 20 MB per letter; email up to 15 MB; 12,000 characters of text per letter.
- 20 AI readings per device per day, and a global cap of $0.50 a day (about 330 letters). Past either, Unpile reads letters on the device and finishes them later.
- Running your own instance costs about **$5/month** (Cloudflare Workers Paid) **+ ~$1/month** for a domain **+ at most ~$15/month** of Gemini at the default cap. A typical one-page letter costs about $0.0015 to read.

## Run your own instance

You need a Cloudflare account on Workers Paid, a Gemini API key on a project with billing enabled, and (for email forwarding) a domain on Cloudflare. In a terminal with `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` exported:

```bash
pnpm install
cd apps/worker
pnpm exec wrangler d1 create unpile            # put the database_id into wrangler.jsonc
pnpm exec wrangler r2 bucket create unpile-mail
cd ../.. && pnpm run vapid-keys                # VAPID_PUBLIC_KEY goes into wrangler.jsonc
cd apps/worker
pnpm exec wrangler secret put VAPID_PRIVATE_JWK
pnpm exec wrangler secret put TURNSTILE_SECRET # from a Managed Turnstile widget
pnpm exec wrangler secret put GEMINI_API_KEY
pnpm exec wrangler d1 migrations apply unpile --remote
cd ../.. && pnpm run deploy
```

Then set `VAPID_SUBJECT`, `TURNSTILE_SITE_KEY` and (for email) `INTAKE_DOMAIN` in `apps/worker/wrangler.jsonc`, and for email forwarding enable Email Routing on your domain with a catch-all rule that sends to the `unpile` Worker. The full walkthrough is in [docs/SPEC.md §13](docs/SPEC.md#13-operations). Check `/api/health` after each deploy.

## Develop

```bash
pnpm install
pnpm dev                 # app on http://localhost:5173, API on http://127.0.0.1:8787
```

The local Worker uses a fixture model, so the sample and the fixture letters work with no keys at all. Before a commit, run `pnpm run check` (format, lint, typecheck and unit tests); `pnpm run e2e` runs the Playwright suite against a local Worker. See [CONTRIBUTING.md](CONTRIBUTING.md), and the design in [docs/SPEC.md](docs/SPEC.md) and [docs/adr/](docs/adr/).

## Roadmap

After v1.0.0: payment QR codes (EPC "GiroCode") from checked fields; encrypted server-side backup and multi-device sync; "Share to Unpile" on Android; rotating the email address; French, Dutch, Spanish and Italian; appointment times; Declarative Web Push on iOS 18.4+; household sharing.

## Contributing

Issues and pull requests are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) first; every fixture is fictional, and no real letters or personal data belong in the repository.

## License

[MIT](LICENSE). Third-party components are listed in [NOTICE](NOTICE).
