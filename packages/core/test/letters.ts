// The §15.1 letters as their `.txt` renderings, so core tests don't depend on Phase 2's files.

export const BRIGHTWATER_BILL = `Brightwater Utilities Ltd
1 Example Quay, Dublin 2, Ireland

Alex Murphy
14 Sample Street
Cork

Invoice date: 15 December 2026
Invoice number: 4471-0093
Customer number: 558120

Your electricity bill for November 2026

Amount due: €84.20
Please pay by 14 January 2027.

Pay by bank transfer:
IBAN: IE29 AIBK 9311 5212 3456 78
BIC: AIBKIE2D
Reference: 4471-0093

Questions? Write to billing@brightwater.example`;

export const BRIGHTWATER_REMINDER = `Brightwater Utilities Ltd
1 Example Quay, Dublin 2, Ireland

Alex Murphy
14 Sample Street
Cork

Date: 18 January 2027
Payment reminder
Invoice number: 4471-0093

We have not received your payment of €84.20 for invoice 4471-0093.
Please pay by 28 January 2027.

IBAN: IE29 AIBK 9311 5212 3456 78
Reference: 4471-0093`;

export const BRIGHTWATER_NEW_BANK = `Brightwater Utilities Ltd
1 Example Quay, Dublin 2, Ireland

Alex Murphy
14 Sample Street
Cork

Invoice date: 20 December 2026
Invoice number: 4502-0107

Your gas bill for November 2026

Amount due: €126.50
Please pay by 10 January 2027.

Our bank details have changed. Please pay to:
IBAN: GB33 BUKB 2020 1555 5555 55
Reference: 4502-0107`;

export const LAKESIDE_INVOICE = `Lakeside Internet GmbH
Seestraße 5, 10115 Berlin

Alex Murphy
14 Sample Street
Cork

Rechnung Nr. RE-2026-1207
Rechnungsdatum: 07.12.2026

Internet Dezember 2026
Rechnungsbetrag: 39,99 €
Zahlbar bis: 05.01.2027

IBAN: DE89 3704 0044 0532 0130 00
Verwendungszweck: RE-2026-1207`;

export const HARBOR_DENTAL = `From: Harbor Dental <reminders@harbor-dental.example>
Subject: Appointment reminder
Date: Tue, 15 Dec 2026 10:00:00 +0000

Dear Alex,
This is a reminder of your dental check-up on 12 January 2027 at 10:30.
Harbor Dental
`;

export const LETTERS = {
  "brightwater-bill": BRIGHTWATER_BILL,
  "brightwater-reminder": BRIGHTWATER_REMINDER,
  "brightwater-new-bank": BRIGHTWATER_NEW_BANK,
  "lakeside-invoice": LAKESIDE_INVOICE,
  "harbor-dental": HARBOR_DENTAL,
} as const;
