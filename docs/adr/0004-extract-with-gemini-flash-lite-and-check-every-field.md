# 0004. Extract with Gemini 3.5 Flash-Lite, and check every field against the letter

- **Status:** accepted
- **Date:** 2026-12-02

## Context
A letter's text has to become a short list of actions with a payee, amount, due date, IBAN and reference. Heuristics alone miss too much on real letters, and on-device models are still hundreds of megabytes (ADR 0001). A hosted model is good enough, but it can misread, "correct" a digit, or be steered by a malicious letter. Unpile runs on a $5 plan, so every call must be cheap and capped.

## Decision
- **One structured call per letter** to `gemini-3.5-flash-lite` (`GEMINI_MODEL`) through the Worker, with the SPEC §5.1 JSON Schema in `generationConfig.responseFormat.text` (`mimeType: "APPLICATION_JSON"`), `maxOutputTokens` 1200, and default temperature and thinking. The key travels only in the `x-goog-api-key` header. The prompt treats the letter as data inside `<letter>` tags.
- **Every field carries a verbatim quote.** `parseExtraction` drops anything malformed. The app then checks each field against the letter's own text (`verifyField`, SPEC §5.3): find the quote with bounded edit distance, re-parse the value from the letter's characters at that spot (never from the model's quote), and sanity-check ranges. Only then is a field "Found in the letter"; anything else says "Please check".
- **Budgets before the call** (SPEC §5.7): a per-device daily quota and a global daily reservation in nano-dollars, both taken with conditional `UPDATE`s before the model is called, settled to the actual cost on success and refunded on failure. The default cap is $0.50 a day.
- **Failures degrade, they don't block.** A 429, 5xx after one retry, a timeout, a non-`STOP` finish or bad JSON maps to `model_unavailable` or `model_bad_output`. The app then reads the letter with basic mode on the device and retries later from its outbox.
- **A fixture model** with the same interface serves development, tests and e2e, and production refuses it.
- If the live API rejects `responseFormat`, the request switches to the older documented shape (`responseMimeType: "application/json"` with `responseJsonSchema`), recorded here. The human's `pnpm run gemini:smoke` confirms the shape.

## Alternatives considered
- **A larger model (Flash or Pro):** better on messy scans, but 5–20 times the cost per letter, and the field checks already catch most mistakes.
- **Trusting the model's values:** simpler UI, but a single changed digit in an IBAN is exactly the failure that costs users money.
- **Server-side OCR plus a model:** sends images to the server, which ADR 0001 rules out.
- **Heuristics only:** kept as basic mode and private mode, but too weak as the default.

## Consequences
- Google sees the text of letters sent for extraction, under paid-tier terms; the privacy page says so, and private mode avoids it.
- Each one-page letter costs about $0.0015, so the default cap covers about 330 letters a day.
- The checks depend on good OCR. A badly photographed letter yields "Please check" rather than wrong values, which is the intended failure.
- Model and price changes are configuration (`GEMINI_MODEL`, `PRICE_*_NANO_PER_TOKEN`), not code.
