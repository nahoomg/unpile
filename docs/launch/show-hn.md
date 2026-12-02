# Show HN (draft)

**Title:** Show HN: Unpile – turn paper mail into a checked to-do list, read on your phone

**Link:** https://github.com/nahoomg/unpile (live demo: https://<domain>)

**First comment:**

Hi HN, I built Unpile because the letters that matter (bills, tax letters, fines) look exactly like the ones that don't, and the deadlines only show up when the late fee does.

You photograph a letter or forward a bill to a private address. Unpile reads it in the browser (pdf.js, Tesseract.js compiled to WebAssembly), sends only the text to Gemini 3.5 Flash-Lite through a Cloudflare Worker for structured extraction, and then checks every field against the letter before showing it:

- each field must come with a verbatim quote; the app finds it with bounded edit distance (so OCR noise is fine), widens to whole words, and re-parses the value from the *letter's* characters, so a model that "corrects" a digit while copying gets caught;
- IBANs get mod-97 and per-country length checks, amounts need a matching currency, dates must be unambiguous and in range;
- anything that fails says "Please check" with the reason, and tapping a field highlights the quote on the page image.

Some design choices that might interest people here:

- No accounts. A device's identity is a 128-bit recovery code; ECDSA and HPKE keys are derived from it with HKDF and @noble/curves and imported into WebCrypto as non-extractable keys. Every API call is signed.
- Forwarded email is HPKE-sealed (RFC 9180) to the device inside the Worker's `email()` handler before anything is stored; the server never parses MIME.
- Web push payloads are encrypted on the device (RFC 8291) for its own subscription, so the server stores ciphertext and a send time and only signs VAPID JWTs.
- Spend is capped: a per-device daily quota and a global daily budget reserved with conditional SQL updates before each model call, refunded on failure. Basic on-device heuristics take over when the AI is paused.

It's MIT-licensed, about $6/month to self-host, and the sample works offline with no sign-up. Known gaps: no handwriting, English and German only, and iOS only delivers notifications to Home Screen apps.

Happy to answer anything, and I'd especially like to hear about letters that break it.
