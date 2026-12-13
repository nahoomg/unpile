// A small hash router: #/, #/item/:id, #/settings, #/privacy, #/restore.

export type Route =
  | { name: "home" }
  | { name: "item"; id: string }
  | { name: "settings" }
  | { name: "privacy" }
  | { name: "restore" }
  | { name: "notfound" };

export function parseHash(hash: string): Route {
  const path = hash.replace(/^#/, "") || "/";
  if (path === "/") return { name: "home" };
  if (path === "/settings") return { name: "settings" };
  if (path === "/privacy") return { name: "privacy" };
  if (path === "/restore") return { name: "restore" };
  const item = /^\/item\/([A-Za-z0-9_-]{1,64})$/.exec(path);
  if (item?.[1] !== undefined) return { name: "item", id: item[1] };
  return { name: "notfound" };
}

export function href(route: Route): string {
  switch (route.name) {
    case "home":
    case "notfound":
      return "#/";
    case "item":
      return `#/item/${route.id}`;
    default:
      return `#/${route.name}`;
  }
}

export function navigate(route: Route): void {
  location.hash = href(route);
}
