<script lang="ts">
  import { S } from "../lib/strings.ts";
  import type { DocumentRecord } from "../lib/types.ts";

  let { doc }: { doc: DocumentRecord } = $props();

  const pageTexts = $derived(doc.text.split("\n\f\n"));
</script>

{#if doc.truncated}
  <p class="note">{S.partlyRead}</p>
{/if}
<details class="text">
  <summary>{S.letterText}</summary>
  {#each pageTexts as text, i (i)}
    <pre data-testid="letter-text">{text}</pre>
  {/each}
</details>

<style>
  summary {
    cursor: pointer;
    min-height: var(--tap);
    display: flex;
    align-items: center;
    font-weight: 600;
  }
  pre {
    white-space: pre-wrap;
    word-break: break-word;
    font-family: inherit;
    font-size: var(--text-small);
    background: var(--surface-2);
    border-radius: var(--radius-s);
    padding: var(--space-3);
    margin: 0 0 var(--space-2);
  }
  .note {
    color: var(--check);
  }
</style>
