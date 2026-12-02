/// <reference lib="webworker" />
// The service worker: precache, offline navigation, cache-first OCR and sample assets, and push.

import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  precacheAndRoute,
} from "workbox-precaching";
import { NavigationRoute, registerRoute } from "workbox-routing";
import { CacheFirst } from "workbox-strategies";
import { S } from "./lib/strings.ts";

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null } | string>;
};

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

registerRoute(
  new NavigationRoute(createHandlerBoundToURL("/index.html"), { denylist: [/^\/api\//] }),
);

registerRoute(
  ({ url, sameOrigin }) =>
    sameOrigin && (url.pathname.startsWith("/ocr/") || url.pathname.startsWith("/sample/")),
  new CacheFirst({ cacheName: "unpile-assets" }),
);

self.addEventListener("message", (event: ExtendableMessageEvent) => {
  const data: unknown = event.data;
  if (typeof data === "object" && data !== null && "type" in data && data.type === "SKIP_WAITING") {
    void self.skipWaiting();
  }
});

// Fallback text for an unreadable payload. iOS requires a notification for every push.
const FALLBACK_TITLE = S.pushFallbackTitle;
const FALLBACK_BODY = S.pushFallbackBody;

interface Shown {
  title: string;
  body: string;
  tag: string | undefined;
  itemId: string | undefined;
}

function readPayload(data: PushMessageData | null): Shown {
  const fallback = {
    title: FALLBACK_TITLE,
    body: FALLBACK_BODY,
    tag: undefined,
    itemId: undefined,
  };
  if (data === null) return fallback;
  let value: unknown;
  try {
    value = data.json();
  } catch {
    return fallback;
  }
  if (typeof value !== "object" || value === null) return fallback;
  const { title, body, tag, itemId } = value as Record<string, unknown>;
  if (typeof title !== "string" || title === "") return fallback;
  return {
    title,
    body: typeof body === "string" ? body : "",
    tag: typeof tag === "string" ? tag : undefined,
    itemId: typeof itemId === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(itemId) ? itemId : undefined,
  };
}

self.addEventListener("push", (event: PushEvent) => {
  const shown = readPayload(event.data);
  const options: NotificationOptions = {
    body: shown.body,
    data: { itemId: shown.itemId ?? null },
    icon: "/icons/icon-192.png",
    badge: "/icons/badge-96.png",
  };
  if (shown.tag !== undefined) options.tag = shown.tag;
  event.waitUntil(self.registration.showNotification(shown.title, options));
});

self.addEventListener("notificationclick", (event: NotificationEvent) => {
  event.notification.close();
  const data: unknown = event.notification.data;
  const itemId =
    typeof data === "object" && data !== null && "itemId" in data && typeof data.itemId === "string"
      ? data.itemId
      : null;
  const url = itemId === null ? "/" : `/#/item/${itemId}`;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const open = windows[0];
      if (open !== undefined) {
        const focused = await open.focus();
        if (itemId !== null) await focused.navigate(url);
        return;
      }
      await self.clients.openWindow(url);
    })(),
  );
});
