// Every user-visible string in the app (SPEC §10.3). Tests assert some of these verbatim.

export const S = {
  appName: "Unpile",
  emptyTitle: "Nothing to do",
  emptyText: "Snap a letter or forward a bill, and Unpile tells you what it wants and when.",
  addLetter: "Add a letter",
  takePhoto: "Take a photo",
  chooseFile: "Choose a file",
  trySample: "Try a sample letter",
  settings: "Settings",
  back: "Back",
  notFound: "This page doesn't exist.",
  goHome: "Go to the list",
  close: "Close",
  loading: "Checking…",

  // Capture and reading (SPEC §10.3)
  addAnotherPage: "Add another page",
  done: "Done",
  pagesSelected: "{n} pages ready",
  onePageSelected: "1 page ready",
  cancel: "Cancel",
  reading: "Reading page {n} of {total}… {pct}%",
  understanding: "Understanding the letter…",
  checking: "Checking it against the letter…",
  tooLarge: "This file is too large. The limit is 20 MB.",
  tooManyPages: "This letter has too many pages. The limit is 10.",
  unsupported: "Unpile can't read this kind of file. Use a photo, PNG, JPEG or PDF.",
  cantDecode: "Unpile couldn't open this image.",
  cantOpenPdf: "Unpile couldn't open this PDF.",
  readFailed: "Unpile couldn't read this letter.",
  partlyRead: "Only the first part of this letter was read.",
  tryAgain: "Try again",
  discard: "Discard",
  letters: "Letters",
  letterText: "Letter text",
  pageOf: "Page {n} of {total}",
  pageCount: "{n} pages",
  onePage: "1 page",
  sampleName: "Sample letter",

  // Banners (SPEC §10.3)
  readOnDevice: "Read on this device",
  sampleLabel: "Sample letter. It uses a saved AI reading, so it works offline.",
  aiPaused:
    "AI reading is paused for today. Unpile read this letter on your device, so please check the fields.",
  offline: "You're offline. Unpile will finish reading when you're back online.",
  recoveryBanner: "Save your recovery code, so you can restore Unpile on a new phone.",
  saveCode: "Save it",
  updateBanner: "A new version is ready.",
  reload: "Reload",
  dismiss: "Dismiss",

  // Home groups
  overdue: "Overdue",
  thisWeek: "This week",
  later: "Later",
  noDate: "No date",
  doneGroup: "Done ({n})",
  noActionNeeded: "No action needed",
  mergedLetters: "{n} letters",
  pleaseCheck: "Please check",
  allChecked: "Checked",
  dueOn: "Due {date}",

  // Item
  fieldPayee: "Payee",
  fieldAmount: "Amount",
  fieldDueDate: "Due date",
  fieldIban: "IBAN",
  fieldReference: "Reference",
  statusVerified: "✓ Found in the letter",
  statusNeedsCheck: "⚠ Please check",
  statusSuggested: "Suggested",
  statusConfirmed: "Confirmed by you",
  statusEdited: "Edited by you",
  reasonQuoteNotFound: "We couldn't find this in the letter.",
  reasonValueMismatch: "This doesn't match what the letter says.",
  reasonAmbiguousDate: "This date could be read two ways.",
  reasonOutOfRange: "This value looks unusual.",
  reasonBadChecksum: "This IBAN has a typo or is incomplete.",
  reasonUnparsable: "We couldn't read this value.",
  copy: "Copy",
  copied: "Copied",
  confirm: "Confirm",
  edit: "Edit",
  save: "Save",
  showInLetter: "Show {field} in the letter",
  summaryAi: "Summary (AI)",
  ibanWarning:
    "Careful: {sender} asked you to pay a different account before (ending {last4}). Check with them before you pay.",
  lettersTitle: "Letters",
  letterReceived: "Letter received {date}",
  historyDueChanged: "Due date changed from {from} to {to}",
  historyAmountChanged: "Amount changed from {from} to {to}",
  historyLetterAdded: "Another letter arrived for this item.",
  historyReopened: "Reopened by a payment reminder.",
  markDone: "Mark done",
  reopen: "Reopen",
  remindMe: "Remind me",
  addToCalendar: "Add to calendar",
  delete: "Delete",
  deleteConfirm: "Delete this item and its letters from this device?",
  deleteYes: "Delete",
  itemMissing: "This item no longer exists.",
  backToList: "Back to the list",
  highlightOf: "Highlighted in the letter: {quote}",
  quoteExcerpt: "From the letter",

  // Email intake (SPEC §4.5, §10.2)
  checkMail: "Check mail",
  checkingMail: "Checking mail…",
  emailTitle: "Email address",
  emailOff: "Get a private address to forward bills to.",
  emailTurnOn: "Turn on",
  emailCreating: "Creating your address…",
  emailNotSetUp: "Email forwarding isn't set up on this server.",
  emailFailed: "Unpile couldn't create your address. Check your connection and try again.",
  emailExplain: "Forward bills and letters to this address, and Unpile reads them on this device.",
  emailForwardHint: "Forward bills to {address}",
  mailImportFailed: "Unpile couldn't import a forwarded message.",
  mailCheckFailed: "Unpile couldn't check for mail. Check your connection and try again.",

  // Settings → Reading
  readingTitle: "Reading",
  ocrLanguages: "Letter languages",
  ocrEng: "English",
  ocrDeu: "German",
  ocrBoth: "English and German",
  privateMode: "Private mode",
  privateModeExplain:
    "Keep letters fully on this device. Unpile reads them with basic rules instead of AI, so please check the fields.",

  // Reminders (SPEC §7.4)
  remindDueIn: "Due in {n} days: {payee}",
  remindDueTomorrow: "Due tomorrow: {payee}",
  remindDueToday: "Due today: {payee}",
  remindRef: "ref {reference}",
  digestOne: "This week: 1 thing due",
  digestMany: "This week: {n} things due",
  remindTitle: "Remind me",
  remind3: "3 days before",
  remind1: "1 day before",
  remind0: "On the day",
  remindPick: "Pick a date and time",
  remindPickLabel: "Date and time",
  remindSet: "Set reminder",
  remindScheduled: "Reminder set for {when}.",
  remindersFor: "Reminders",
  remindNeedsNotifications: "Turn on notifications in Settings to get reminders on this device.",
  remindIosInstall:
    "On iPhone, reminders need Unpile on your Home Screen. You can still add a calendar event.",
  remindNotConfigured:
    "Notifications aren't set up on this server. You can still add a calendar event.",
  remindDenied: "Notifications are blocked for Unpile. You can still add a calendar event.",
  remindPast: "That time has already passed.",
  calendarNoDate: "This item has no due date for a calendar event.",
  reminderDaysTitle: "Remind me before things are due",
  autoReminders: "Remind me automatically",
  digestTitle: "Weekly digest",
  digestOff: "Off",
  digestSun: "Sunday 18:00",
  digestMon: "Monday 08:00",

  // Settings → Notifications
  notificationsTitle: "Notifications",
  notificationsOff: "Notifications are off.",
  notificationsOn: "Notifications are on.",
  notificationsTurningOn: "Turning on…",
  notificationsDenied:
    "Notifications are blocked for Unpile. Allow them in your browser's site settings, then try again.",
  notificationsUnsupported: "This browser can't show notifications from Unpile.",
  notificationsNotConfigured: "Notifications aren't set up on this server.",
  notificationsExpired: "Notifications stopped working on this device. Turn them on again.",
  notificationsFailed:
    "Unpile couldn't turn on notifications. Check your connection and try again.",
  enableNotifications: "Enable notifications",
  sendTestNotification: "Send a test notification",
  testNotificationSent: "A test notification is on its way. It should arrive in about 2 minutes.",
  iosInstallTitle: "On iPhone, notifications need the Home Screen app:",
  iosInstallSteps: [
    "Open Unpile in Safari.",
    "Tap Share, then Add to Home Screen.",
    "Open Unpile from your Home Screen, and come back to Settings.",
  ],

  // Push payloads (plaintext, encrypted on the device)
  pushNewMailTitle: "New mail in Unpile",
  pushNewMailBody: "Open Unpile to read it.",
  pushTestTitle: "Unpile test notification",
  pushTestBody: "Notifications work. Unpile will remind you before things are due.",
  pushFallbackTitle: "Unpile",
  pushFallbackBody: "Open Unpile to see what's new.",

  // Settings → Recovery code
  recoveryTitle: "Recovery code",
  recoveryExplain:
    "Your recovery code is the key to your Unpile address and reminders. Write it down and keep it safe: it's the only way to restore Unpile on a new phone.",
  showCode: "Show",
  hideCode: "Hide",
  savedCode: "I saved it",
  savedCodeDone: "Thanks. Keep it somewhere safe.",
  restoreLink: "Restore from a recovery code",

  // Restore
  restoreTitle: "Restore from a recovery code",
  restoreExplain:
    "Enter the recovery code you saved. This device takes over your email address and reminders, and the old device stops getting them.",
  restoreLabel: "Recovery code",
  restoreButton: "Restore",
  restoring: "Restoring…",
  restoreBadCode: "That code isn't right. Check each character and try again.",
  restoreFailed: "Unpile couldn't reach the server. Check your connection and try again.",
  restoreDone: "Restored. This device now uses that recovery code.",
} as const;

/** Fills `{name}` placeholders. */
export function fmt(template: string, values: Readonly<Record<string, string | number>>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => {
    const value = values[key];
    return value === undefined ? whole : String(value);
  });
}
