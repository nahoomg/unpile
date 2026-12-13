# LinkedIn post (draft)

Most households still get paper mail with real deadlines: utility and medical bills, tax and council letters, insurance renewals. The important part (amount, due date, account, reference) is buried in boilerplate, and missing it costs late fees.

I've just released **Unpile**, a free and open-source app that turns a photo of a letter (or a forwarded email bill) into a short, checked to-do list.

What I think is different:
- **Checked, not trusted.** The AI has to quote the letter for every field. Unpile finds each quote in the letter's own text, re-reads the value there, and only then marks it "Found in the letter". Tap a field and the page scrolls to the highlighted words.
- **Private by architecture.** Letters are read on the device. Forwarded email is encrypted to the device on arrival, reminders are encrypted on the device, and the server never stores letter content in plaintext.
- **Fraud-aware.** If a sender suddenly asks you to pay a different bank account, Unpile warns you first.
- **No app store, no account.** It installs from the browser on Android, iPhone and desktop.

It's MIT-licensed and runs on a single Cloudflare Worker, so anyone can self-host it for a few dollars a month.

Try the sample letter (no sign-up): https://<domain>
Code and design docs: https://github.com/nahoomg/unpile

I'd love feedback, especially from anyone who manages paperwork for a parent or a small business.
