<script lang="ts">
  import { restoreFromCode } from "../lib/identity.ts";
  import { S } from "../lib/strings.ts";

  let { onRestored }: { onRestored: () => void } = $props();

  let code = $state("");
  let busy = $state(false);
  let error = $state("");

  async function submit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    error = "";
    busy = true;
    try {
      const identity = await restoreFromCode(code);
      if (identity === null) {
        error = S.restoreBadCode;
        return;
      }
      onRestored();
    } catch {
      error = S.restoreFailed;
    } finally {
      busy = false;
    }
  }
</script>

<h1 class="title">{S.restoreTitle}</h1>
<form class="card stack" onsubmit={submit}>
  <p>{S.restoreExplain}</p>
  <label for="code">{S.restoreLabel}</label>
  <input
    id="code"
    name="code"
    bind:value={code}
    autocomplete="off"
    autocapitalize="characters"
    spellcheck="false"
    placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"
    required
  />
  <button class="btn primary" type="submit" disabled={busy}>
    {busy ? S.restoring : S.restoreButton}
  </button>
  {#if error !== ""}
    <p class="error" role="alert">{error}</p>
  {/if}
</form>

<style>
  .title {
    font-size: var(--text-title);
    margin: var(--space-4) 0;
  }
  label {
    display: block;
    font-weight: 600;
  }
  input {
    width: 100%;
    min-height: var(--tap);
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--line);
    border-radius: var(--radius-s);
    background: var(--surface);
    font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  }
  .error {
    color: var(--warn);
  }
</style>
