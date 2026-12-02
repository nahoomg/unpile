# Privacy

Unpile reads your letters on your device. Here is exactly what goes where. The app shows the same page under **Settings → Privacy**.

1. **On your device:** your photos and PDFs, the text read from them, your items, the text of your reminders, and your recovery code.
2. **On the server:** your device's public keys, its push endpoint, encrypted mail for up to 30 days, encrypted reminders until they're sent, daily usage counts, timestamps and sizes. No names, no contacts, and no letter content in plaintext.
3. **AI reading:** the letter's text, never the image, passes through Unpile's server to Google's Gemini API on a paid plan. Google doesn't use it to improve its products, and keeps it for a limited time for abuse monitoring. **Private mode** turns AI reading off.
4. **Email forwarding:** Cloudflare receives the message, and Unpile encrypts it to your device straight away.
5. **Notifications:** encrypted on your device. Push services see only ciphertext.
6. **None of these:** no accounts, ads, analytics or trackers.
7. **Deleting:** **Settings → Delete everything** removes your data from your device and from the server immediately.
8. **Open source:** the code is at <https://github.com/nahoomg/unpile>. To report a security problem, see [SECURITY.md](SECURITY.md).
9. **Who runs this instance:** this instance of Unpile is run by nahom. To get in touch, open an issue at <https://github.com/nahoomg/unpile/issues>.

## How it works, for the curious

- Photos and PDFs are read with pdf.js and Tesseract.js in your browser. Images never leave your device.
- Your device holds keys derived from your recovery code. The server only ever sees the public halves.
- Forwarded email is sealed with HPKE (RFC 9180) to your device's key the moment it arrives, and only your device can open it.
- Reminders are encrypted on your device for your own push subscription (RFC 8291). The server stores the ciphertext and a send time, and never sees what a reminder says.
- The server logs only counts, sizes and status codes.

See [docs/adr/0001-keep-letter-content-off-the-server.md](docs/adr/0001-keep-letter-content-off-the-server.md) for the design.
