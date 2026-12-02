# 0003. Identify devices by a recovery code, without accounts

- **Status:** accepted
- **Date:** 2026-12-02

## Context
The server needs to know which device is calling, for three reasons: to rate-limit AI readings per device, to deliver sealed mail to the right device, and to send that device's reminders. Unpile's users aren't technical, and ADR 0001 rules out the server holding anything that identifies a person. Accounts would need email addresses or passwords, password resets, and a place to store them.

## Decision
A device's identity is a 16-byte random secret, shown to the user as a 32-character recovery code (Crockford base32 with a 4-byte checksum, in 8 groups of 4).
- Keys derive deterministically from the secret with HKDF-SHA256 and `@noble/curves` (SPEC §9.2): an ECDSA P-256 sign key, an ECDH P-256 HPKE key for sealed mail, and an AES-256-GCM backup key. The labels (`recovery-code/v1`, `device-sign/v1`, `intake-hpke/v1`, `backup/v1`) are protocol constants.
- The private keys are imported into WebCrypto as non-extractable keys, and stored in IndexedDB by structured clone.
- The device ID is the first 10 bytes of SHA-256 of the sign public key, in lowercase Crockford base32. The server derives it itself from the registered key.
- Every API call after registration is signed (SPEC §4.2): ECDSA over a canonical string of method, path, time and body hash, within ±300 s of server time. Registration is signed with the key it registers, and carries a Turnstile token.
- Restoring on a new phone re-derives the same keys from the code, so the server sees the same device: same email address, same pending mail.
- The app creates the identity only when it first needs the server, so the sample letter works with no request at all.

## Alternatives considered
- **Email and password accounts:** the server would hold personal data and password hashes, and would need resets and email delivery.
- **Passkeys (WebAuthn):** good for sign-in, but a passkey can't derive an HPKE key for sealed mail, and synced passkeys behave differently across iOS, Android and Linux.
- **Random keys with no recovery code:** simpler, but losing the phone would lose the email address and pending mail for good.
- **A bearer token instead of signatures:** a leaked token (logs, proxies) would grant full access; signatures bind each request to its body and time.

## Consequences
- Anyone with the recovery code controls the device's address and reminders, so the app asks the user to save it and treats it like a password.
- One recovery code supports one active device in v1. Restoring moves the identity; items still live only on the device unless exported.
- A replayed signed request within 300 s is accepted. TLS protects requests in transit, and a replayed extraction only spends that device's own quota.
- The device keeps the recovery code itself in IndexedDB so Settings can show it again.
