# Unpile 1.0.0

The first release of Unpile: an installable, open-source web app that turns the paper mail and bills you receive into a short, checked to-do list.

## Highlights

- **Read on your device.** Photos (Tesseract.js OCR, self-hosted), PDFs with or without a text layer (pdf.js), and forwarded email. Up to 10 pages per letter.
- **Checked extraction.** One Gemini 3.5 Flash-Lite call per letter through the Worker, with every field matched to a verbatim quote, re-read from the letter and sanity-checked. Fields show ✓ Found in the letter or ⚠ Please check with the reason, and tapping a field highlights it on the page.
- **Basic mode and Private mode.** On-device rules when the AI is off, paused or offline; the letter is retried from an outbox when it can be.
- **Items that make sense.** Grouped into Overdue, This week, Later and No date. Follow-up letters merge into the item they chase, with a history. A changed bank account raises a warning.
- **Reminders.** Device-encrypted web push at 09:00 before the due date, a weekly digest, a test notification, and calendar files.
- **Email intake.** A private address per device; mail is HPKE-sealed to the device on arrival and deleted after import.
- **No accounts.** A recovery code restores your address and pending mail on a new device. Encrypted backups export and import your items and letters.
- **Settings and privacy.** Reading languages, private mode, storage, AI status, Delete everything (device and server), and a plain-language privacy page.

## Under the hood

- One Cloudflare Worker (D1, R2, Email Routing, Cron Triggers) with signed requests, per-device quotas and a global daily budget.
- RFC 8291 payload encryption on the device, VAPID (RFC 8292) on the Worker, HPKE (RFC 9180) for mail.
- Strict CSP, no third-party scripts except Turnstile, and logs with counts only.

## Known limits

- English and German letters; no handwriting.
- iOS delivers notifications only to the Home Screen app (iOS 16.4+).
- One active device per recovery code.

See the README for installing, self-hosting and costs, and PRIVACY.md for what goes where.
