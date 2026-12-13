// Turnstile: loads Cloudflare's script only when the server has a site key; otherwise the
// server's development skip token is used (SPEC §9.5).

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

interface TurnstileApi {
  render: (
    el: HTMLElement,
    opts: {
      sitekey: string;
      size?: "invisible" | "normal" | "compact" | "flexible";
      appearance?: "always" | "execute" | "interaction-only";
      callback: (token: string) => void;
      "error-callback": () => void;
    },
  ) => string;
  remove: (id: string) => void;
}

let loading: Promise<TurnstileApi> | null = null;

function load(): Promise<TurnstileApi> {
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.async = true;
    script.onload = () => {
      const api = (window as unknown as { turnstile?: TurnstileApi }).turnstile;
      if (api === undefined) reject(new Error("Turnstile failed to load"));
      else resolve(api);
    };
    script.onerror = () => {
      loading = null;
      reject(new Error("Turnstile failed to load"));
    };
    document.head.append(script);
  });
  return loading;
}

export async function turnstileToken(siteKey: string): Promise<string> {
  if (siteKey === "") return "dev-skip";
  const api = await load();
  const host = document.createElement("div");
  host.className = "turnstile-host";
  document.body.append(host);
  try {
    return await new Promise<string>((resolve, reject) => {
      api.render(host, {
        sitekey: siteKey,
        appearance: "interaction-only",
        callback: resolve,
        "error-callback": () => {
          reject(new Error("Turnstile failed"));
        },
      });
    });
  } finally {
    host.remove();
  }
}
