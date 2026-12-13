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
  checking: "Checking…",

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
