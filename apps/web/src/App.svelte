<script lang="ts">
  import { onMount } from "svelte";
  import Home from "./routes/Home.svelte";
  import { parseHash, type Route } from "./lib/router.ts";
  import { S } from "./lib/strings.ts";

  let route: Route = $state(parseHash(location.hash));

  onMount(() => {
    const onHash = (): void => {
      route = parseHash(location.hash);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", onHash);
    return () => {
      window.removeEventListener("hashchange", onHash);
    };
  });
</script>

<header class="top">
  <a class="wordmark" href="#/">{S.appName}</a>
</header>

<main>
  {#if route.name === "home"}
    <Home />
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
  main {
    max-width: var(--max-width);
    margin: 0 auto;
    padding: 0 var(--space-4) 120px;
  }
</style>
