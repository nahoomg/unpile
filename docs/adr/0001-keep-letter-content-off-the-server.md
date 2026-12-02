# 0001. Keep letter content off the server: read on the device, store only ciphertext

- **Status:** accepted
- **Date:** 2026-12-17

## Context
Unpile handles some of the most sensitive paper people own: bills, medical and tax letters, bank details. It's open source and run by one person on a $5 plan, so a breach or a legal demand must not expose anyone's letters.

It still needs a server, for three jobs:
- keeping the Gemini key secret, and capping its spend;
- receiving forwarded email;
- sending reminders while the app is closed.

Its users aren't technical, so there can be no accounts, passwords or key-management screens.

## Decision
The device holds all content. The server holds only what it needs, and anything that resembles content is encrypted to the device.
1. **Reading happens on the device.** pdf.js and Tesseract.js turn pages into text locally, so images never leave the device.
2. **Extraction is transient.** The device sends only text to `/api/extract`. The Worker forwards it to Gemini (paid tier) and returns the result, storing and logging neither. `log.event` accepts only numbers, booleans and fixed enums.
3. **Mail is sealed on arrival.** The email handler HPKE-seals the raw message to the device's public key before writing it to R2, so only the device can open it.
4. **The device encrypts its own reminders.** It encrypts each push payload to its own push subscription (RFC 8291), and uploads the ciphertext with a send time. The server signs with VAPID and delivers it, and never sees `p256dh` or `auth`.
5. **Identity needs no account.** Keys derive from a 128-bit recovery code, and the server knows only public keys.

These were tested during planning:
- HPKE sealing and opening, in Node and in workerd (`@hpke/core` 1.10.1, through `wrangler dev`);
- the email handler's one-shot stream and its rejections, through `wrangler dev`'s local email endpoint;
- device-side RFC 8291 encryption against the RFC's Appendix A vector and `http_ece`;
- VAPID ES256 signatures from WebCrypto, verified with `node:crypto`;
- deterministic key derivation with `@noble/curves`, imported into WebCrypto as non-extractable keys.

## Alternatives considered
- **OCR and storage on the server:** simpler clients, but the server would hold every letter. It breaks the core promise.
- **End-to-end encrypted sync with accounts:** a better multi-device story, but passwords, key escrow and account recovery are too much for v1 and for non-technical users.
- **A standard web-push library, where the server encrypts:** the server would need `p256dh`, `auth` and the plaintext of every reminder.
- **Calendar files only, with no push:** no server state at all, but also no digest and no new-mail alerts. Kept as the fallback.
- **Native apps:** better background behaviour on iOS, but app-store review is an outside blocker, and native code would triple the work.
- **Extraction fully on the device, with a small local model:** the best privacy, but in 2026 a usable model is hundreds of megabytes and slow on mid-range phones. Basic mode and private mode serve users who want no AI.

## Consequences
- The server can't help someone who loses their device and recovery code. In v1, items exist only on the device unless the user exports a backup.
- Google sees the text sent for extraction, under paid-tier terms. The privacy page says so, and private mode avoids it.
- Debugging production is harder, because logs carry only counts and statuses.
- One recovery code supports one active device in v1.
- Every future feature faces the same question: does the server ever need plaintext? If it does, that needs a new ADR.
