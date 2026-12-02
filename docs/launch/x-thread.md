# X thread (draft)

1/
Paper mail still runs on deadlines: utility bills, medical bills, tax letters, fines. I built Unpile, a free and open-source app that turns a photo of a letter into a short, checked to-do list.

Try the sample without signing up: <https://<domain>>

2/
The problem: the part that matters (amount, deadline, IBAN, reference) is buried in boilerplate, so letters pile up. Miss one and you pay late fees. And "our bank details have changed" letters are a favourite scam.

3/
[GIF: try the sample, tap the IBAN, the page scrolls to the highlighted line]

Snap a letter. Unpile reads it on your phone, finds what it wants and by when, and shows you exactly where each detail came from.

4/
How checking works: the AI must quote the letter for every field. Unpile then finds that quote in the letter's own text, re-reads the value from the letter (not from the AI's copy), and checks it: IBAN checksums, currencies, date ranges. Only then: ✓ Found in the letter.

5/
Privacy is the architecture, not a promise:
• photos are read on your device
• forwarded email is encrypted to your device on arrival
• reminders are encrypted on your device
• the server logs counts, never content
• Private mode turns AI off entirely

6/
It also merges follow-up letters into the bill they chase, and warns you if a sender suddenly asks you to pay a different account.

7/
It's a PWA: Android, iPhone (Home Screen) and desktop, no app store, no account. MIT-licensed, and you can self-host it on one Cloudflare Worker for about $6/month.

Code: https://github.com/nahoomg/unpile
