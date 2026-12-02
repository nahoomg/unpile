# Demo script (30 seconds)

For the README GIF and the launch posts. Record the screen part with `RECORD_DEMO=1 pnpm exec playwright test e2e/demo.spec.ts` (writes `docs/media/demo.webm`), then make the GIF:

```bash
ffmpeg -i docs/media/demo.webm -vf "fps=12,scale=420:-1:flags=lanczos" -loop 0 docs/media/demo.gif
```

Then uncomment the GIF line near the top of the README.

## Shot list

| Time | Shot | On screen / voice-over |
|---|---|---|
| 0:00–0:03 | The live link opens on a phone. "Nothing to do." | "This is Unpile. No sign-up." |
| 0:03–0:06 | Tap **Add a letter → Try a sample letter**. Progress: "Reading page 1 of 1… 63%". | "It reads the letter on the phone." |
| 0:06–0:10 | The card appears: **Brightwater Utilities Ltd · €84.20 · Due Thu 14 Jan**, ✓ Checked. | "Payee, amount, due date." |
| 0:10–0:15 | Open the card: four **✓ Found in the letter** badges. Tap **IBAN**; the page scrolls to the highlighted line. | "Every field is matched to the letter itself. Tap it and see where it came from." |
| 0:15–0:18 | Tap **Copy**; the IBAN is on the clipboard without spaces. | "Ready for your banking app." |
| 0:18–0:22 | **Remind me → 3 days before**, then **Add to calendar**. | "A reminder before it's due." |
| 0:22–0:30 | Real phone, real (fictional, printed) letter: take a photo, the item appears with checked and flagged fields. | "Open source, private by design. Link below." |

Tips: use a clean browser profile, light mode, 100 % zoom, notifications off for the recording phone except Unpile. Never film a real letter with real details; print one of the fixtures instead.
