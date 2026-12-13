// Web push on the device (SPEC §7.1): subscribe, keep the subscription in step, and encrypt
// payloads for this device's own subscription. The server never sees p256dh or auth.

import { encryptPushPayload, fromB64u, MAX_PUSH_PLAINTEXT_BYTES, toB64u, utf8 } from "@unpile/core";
import { getConfig, signedFetch } from "./api.ts";
import { getSettings, updateSettings, type PushPayload, type PushSubscriptionKeys } from "./db.ts";
import { ensureIdentity } from "./identity.ts";
import { reuploadAllReminders, syncReminders } from "./reminders.ts";
import { S } from "./strings.ts";

export type PushAvailability = "ok" | "unsupported" | "ios-install" | "denied";

export function isIos(): boolean {
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1)
  );
}

export function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true || matchMedia("(display-mode: standalone)").matches;
}

/** The Permissions API is more reliable than Notification.permission where it exists. */
export async function notificationPermission(): Promise<NotificationPermission> {
  try {
    const status = await navigator.permissions.query({ name: "notifications" });
    return status.state === "prompt" ? "default" : status.state;
  } catch {
    return Notification.permission;
  }
}

export async function pushAvailability(): Promise<PushAvailability> {
  if (isIos() && !isStandalone()) return "ios-install";
  if (
    !("serviceWorker" in navigator) ||
    !("PushManager" in window) ||
    !("Notification" in window)
  ) {
    return "unsupported";
  }
  if ((await notificationPermission()) === "denied") return "denied";
  return "ok";
}

export class PushError extends Error {
  readonly reason: "denied" | "unsupported" | "not_configured";

  constructor(reason: "denied" | "unsupported" | "not_configured") {
    super(reason);
    this.reason = reason;
  }
}

function keysOf(sub: PushSubscription): PushSubscriptionKeys {
  const p256dh = sub.getKey("p256dh");
  const auth = sub.getKey("auth");
  if (p256dh === null || auth === null) throw new PushError("unsupported");
  return {
    endpoint: sub.endpoint,
    p256dh: toB64u(new Uint8Array(p256dh)),
    auth: toB64u(new Uint8Array(auth)),
  };
}

/** Encrypts a payload to this device's own push subscription (RFC 8291). */
export async function encryptForThisDevice(
  payload: PushPayload,
  keys?: PushSubscriptionKeys,
): Promise<string> {
  const sub = keys ?? (await getSettings()).push;
  if (sub === null) throw new PushError("not_configured");
  let bytes = utf8(JSON.stringify(payload));
  if (bytes.length > MAX_PUSH_PLAINTEXT_BYTES) {
    bytes = utf8(JSON.stringify({ ...payload, body: payload.body.slice(0, 200) }));
  }
  const message = await encryptPushPayload(bytes, fromB64u(sub.p256dh), fromB64u(sub.auth));
  return toB64u(message);
}

function newMailPayload(): PushPayload {
  return { v: 1, kind: "mail", title: S.pushNewMailTitle, body: S.pushNewMailBody, tag: "mail" };
}

async function upload(keys: PushSubscriptionKeys): Promise<void> {
  await signedFetch("PUT", "/api/push", {
    endpoint: keys.endpoint,
    newMailPayload: await encryptForThisDevice(newMailPayload(), keys),
  });
}

async function subscribe(vapidPublicKey: string): Promise<PushSubscriptionKeys> {
  const registration = await navigator.serviceWorker.ready;
  const sub = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: fromB64u(vapidPublicKey),
  });
  return keysOf(sub);
}

/** Asks for permission, subscribes, and uploads the endpoint. */
export async function enableNotifications(): Promise<void> {
  const availability = await pushAvailability();
  if (availability === "unsupported" || availability === "ios-install") {
    throw new PushError("unsupported");
  }
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new PushError("denied");
  await ensureIdentity();
  const config = await getConfig();
  if (config.vapidPublicKey === "") throw new PushError("not_configured");
  const keys = await subscribe(config.vapidPublicKey);
  await updateSettings({ push: keys });
  await upload(keys);
  await reuploadAllReminders();
  await syncReminders();
}

export async function notificationsOn(): Promise<boolean> {
  return (await getSettings()).push !== null && (await pushAvailability()) === "ok";
}

/**
 * On app start: if the subscription changed or disappeared while permission is granted,
 * subscribe again, upload the endpoint, and re-encrypt every future reminder.
 */
export async function syncSubscription(): Promise<void> {
  const settings = await getSettings();
  if (settings.push === null || (await pushAvailability()) !== "ok") return;
  if ((await notificationPermission()) !== "granted") return;
  const registration = await navigator.serviceWorker.ready;
  const current = await registration.pushManager.getSubscription();
  if (current !== null) {
    const keys = keysOf(current);
    if (
      keys.endpoint === settings.push.endpoint &&
      keys.p256dh === settings.push.p256dh &&
      keys.auth === settings.push.auth
    ) {
      return;
    }
  }
  const config = await getConfig();
  if (config.vapidPublicKey === "") return;
  const keys = current === null ? await subscribe(config.vapidPublicKey) : keysOf(current);
  await updateSettings({ push: keys });
  await upload(keys);
  await reuploadAllReminders();
}

/** Unsubscribes on the device and clears the endpoint on the server. */
export async function disableNotifications(): Promise<void> {
  if ("serviceWorker" in navigator) {
    const registration = await navigator.serviceWorker.getRegistration();
    const sub = await registration?.pushManager.getSubscription();
    await sub?.unsubscribe();
  }
  await updateSettings({ push: null });
}
