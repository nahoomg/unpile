# Security

Unpile handles bills, bank details and personal letters, so security reports are welcome and taken seriously.

## Reporting a problem

Please report privately through GitHub: open the repository's **Security** tab and choose **Report a vulnerability** (<https://github.com/nahoomg/unpile/security/advisories/new>). Don't open a public issue for a security problem.

Include what you found, how to reproduce it, and what an attacker could do with it. A proof of concept helps, but please use your own test data, never someone else's letters or account.

## What's in scope

- The app (`apps/web`): reading, storage, the service worker, and anything that could run code from a letter or email.
- The Worker (`apps/worker`): request signing, quotas, email intake, push sending and anything that could store or log letter content.
- The shared code (`packages/core`): key derivation, signing, HPKE, RFC 8291 encryption, VAPID and field checks.
- The project's own deployment and its configuration.

Out of scope: problems in Cloudflare, Google, push services or browsers themselves (report those to them), denial of service through traffic volume, and findings that need a device that's already unlocked in someone else's hands.

## What to expect

- An acknowledgement within 3 days.
- An assessment and a plan within 7 days.
- A fix released as soon as it's ready, usually within 30 days, with credit in the release notes if you want it.

Thank you for helping keep people's mail private.
