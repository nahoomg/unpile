# Changelog

All notable changes to this project are documented here. The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.0.0] - 2026-12-21

The first release.

### Added
- Reading on the device: photos with self-hosted Tesseract.js OCR, PDFs with pdf.js (OCR for scanned pages), multi-page letters, and clear errors for files that are too large, too long or unsupported.
- Extraction through one Gemini 3.5 Flash-Lite call per letter, with a per-device daily quota and a global daily budget reserved before each call and refunded on failure.
- Field checks: every field is matched to a verbatim quote, re-read from the letter and sanity-checked (IBAN checksums, currencies, date ranges), with highlights on the page.
- Basic mode and private mode, with an outbox that retries AI reading later.
- Items grouped by due date, merging of follow-up letters with history, and a warning when a sender's bank account changes.
- Copy for amounts, IBANs and references; Confirm and Edit for fields to check.
- Email intake: a private address per device, mail HPKE-sealed to the device on arrival, imported and deleted on the device.
- Device-encrypted web push reminders, a weekly digest, a test notification, and calendar files.
- Accounts-free identity from a recovery code, restore on a new device, encrypted backup export and import, and Delete everything.
- The privacy page, PRIVACY.md, SECURITY.md and NOTICE.
- The sample letter, which works offline with no sign-up.
- An installable PWA with offline support, a strict Content Security Policy and security headers.
