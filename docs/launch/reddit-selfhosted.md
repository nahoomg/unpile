# r/selfhosted post (draft)

**Title:** Unpile: an open-source PWA that turns paper mail into a checked to-do list, one Cloudflare Worker to self-host

I wanted something to deal with the pile of letters (bills, tax, insurance, fines) without handing my mail to yet another closed app, so I built **Unpile** and open-sourced it (MIT).

**What it does**
- Photograph a letter, pick a PDF, or forward a bill to your private address.
- It reads the letter *in the browser* (pdf.js and Tesseract.js), extracts pay/attend/reply actions, and checks every field against a verbatim quote from the letter. Tap a field and it highlights the source on the page.
- Merges follow-up letters, warns when a sender's IBAN changes, reminds you by push or calendar file, and sends a weekly digest.

**Why self-hosters might like it**
- The server never stores letter content in plaintext: email is HPKE-encrypted to your device on arrival, reminders are encrypted on the device, and logs hold only counts.
- No accounts: a recovery code derives your device keys.
- One deployable: a Cloudflare Worker with D1, R2, Email Routing and a cron. Roughly $5/month for Workers Paid, a domain, and a capped Gemini bill (or turn AI off with Private mode and use the on-device rules).
- Everything the app loads is self-hosted, including the OCR engine and language data. No CDNs, fonts or analytics.

**Not self-hostable on your own metal yet:** it's built on Cloudflare's runtime (workerd). A Docker/`workerd` target is on the list if people want it.

Repo and setup guide: https://github.com/nahoomg/unpile
Demo (sample letter, no sign-up): https://<domain>

Feedback very welcome, especially on the self-hosting docs.
