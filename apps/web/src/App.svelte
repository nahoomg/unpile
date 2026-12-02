<script lang="ts">
  import { onMount } from "svelte";
  import Home from "./routes/Home.svelte";
  import Item from "./routes/Item.svelte";
  import Privacy from "./routes/Privacy.svelte";
  import Restore from "./routes/Restore.svelte";
  import Settings from "./routes/Settings.svelte";
  import { appEnv } from "./lib/env.ts";
  import { getSettings } from "./lib/db.ts";
  import { processOutbox } from "./lib/flow.ts";
  import { checkMail, refreshIntakeAddress } from "./lib/intake.ts";
  import { syncSubscription } from "./lib/push.ts";
  import { navigate, parseHash, type Route } from "./lib/router.ts";
  import { S } from "./lib/strings.ts";
  import { hooks, ui } from "./lib/ui.svelte.ts";

  let route: Route = $state(parseHash(location.hash));

  onMount(() => {
    const onHash = (): void => {
      route = parseHash(location.hash);
      window.scrollTo(0, 0);
    };
    const retry = (): void => {
      void processOutbox(hooks, appEnv).catch(() => undefined);
      void checkMail(hooks, appEnv, { auto: true }).catch(() => undefined);
    };
    const onOnline = (): void => {
      ui.online = true;
      retry();
    };
    const onOffline = (): void => {
      ui.online = false;
    };
    const onVisible = (): void => {
      if (document.visibilityState === "visible") retry();
    };
    window.addEventListener("hashchange", onHash);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    document.addEventListener("visibilitychange", onVisible);
    void syncSubscription().catch(() => undefined);
    void getSettings().then((settings) => {
      ui.intakeAddress = settings.intakeAddress;
      retry();
    });
    return () => {
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("visibilitychange", onVisible);
    };
  });
</script>

<header class="top">
  <a class="wordmark" href="#/">{S.appName}</a>
  <span class="spacer"></span>
  {#if ui.intakeAddress !== null}
    <button
      class="btn small"
      type="button"
      onclick={() => {
        void checkMail(hooks, appEnv).catch(() => {
          hooks.failed({
            id: crypto.randomUUID(),
            files: [],
            source: "email",
            message: S.mailCheckFailed,
          });
        });
      }}
    >
      {S.checkMail}
    </button>
  {/if}
  <a class="icon-link" href="#/settings" aria-label={S.settings}>
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M19.4 13a7.6 7.6 0 0 0 0-2l2.1-1.6-2-3.4-2.5 1a7.4 7.4 0 0 0-1.7-1L15 3.3h-4l-.4 2.7a7.4 7.4 0 0 0-1.7 1l-2.5-1-2 3.4L6.6 11a7.6 7.6 0 0 0 0 2l-2.1 1.6 2 3.4 2.5-1a7.4 7.4 0 0 0 1.7 1l.4 2.7h4l.4-2.7a7.4 7.4 0 0 0 1.7-1l2.5 1 2-3.4zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z"
        transform="translate(-1 0)"
      />
    </svg>
  </a>
</header>

<main>
  {#if route.name === "home"}
    <Home />
  {:else if route.name === "item"}
    <Item id={route.id} />
  {:else if route.name === "settings"}
    <Settings />
  {:else if route.name === "privacy"}
    <Privacy />
  {:else if route.name === "restore"}
    <Restore
      onRestored={() => {
        navigate({ name: "home" });
        void refreshIntakeAddress()
          .then((address) => {
            ui.intakeAddress = address;
            return checkMail(hooks, appEnv);
          })
          .catch(() => undefined);
      }}
    />
  {:else}
    <p>{S.notFound} <a href="#/">{S.goHome}</a></p>
  {/if}
</main>

<style>
  .top {
    position: sticky;
    top: 0;
    z-index: 5;
    display: flex;
    align-items: center;
    gap: var(--space-2);
    max-width: var(--max-width);
    margin: 0 auto;
    padding: var(--space-2) var(--space-4);
    background: var(--paper);
  }
  .wordmark {
    font-weight: 700;
    font-size: 20px;
    color: var(--ink);
    text-decoration: none;
    min-height: var(--tap);
    display: inline-flex;
    align-items: center;
  }
  .spacer {
    flex: 1;
  }
  .icon-link {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: var(--tap);
    min-height: var(--tap);
    color: var(--ink);
    border-radius: var(--radius-pill);
  }
  main {
    max-width: var(--max-width);
    margin: 0 auto;
    padding: 0 var(--space-4) 120px;
  }
</style>
