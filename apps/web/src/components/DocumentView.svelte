<script lang="ts">
  import { onDestroy } from "svelte";
  import { pageImages } from "../lib/store.ts";
  import { fmt, S } from "../lib/strings.ts";
  import type { DocumentRecord } from "../lib/types.ts";

  let { doc }: { doc: DocumentRecord } = $props();

  let urls: string[] = $state([]);

  $effect(() => {
    const id = doc.id;
    let cancelled = false;
    void pageImages(id).then((images) => {
      if (cancelled) return;
      for (const url of urls) URL.revokeObjectURL(url);
      urls = images.sort((a, b) => a.page - b.page).map((image) => URL.createObjectURL(image.blob));
    });
    return () => {
      cancelled = true;
    };
  });

  onDestroy(() => {
    for (const url of urls) URL.revokeObjectURL(url);
  });

  const pageTexts = $derived(doc.text.split("\n\f\n"));
</script>

<div class="doc">
  {#if doc.truncated}
    <p class="note">{S.partlyRead}</p>
  {/if}
  {#each urls as url, i (url)}
    <img
      src={url}
      alt={fmt(S.pageOf, { n: i + 1, total: urls.length })}
      data-testid="page-image"
      loading="lazy"
    />
  {/each}
  <details>
    <summary>{S.letterText}</summary>
    {#each pageTexts as text, i (i)}
      <pre data-testid="letter-text">{text}</pre>
    {/each}
  </details>
</div>

<style>
  .doc {
    display: grid;
    gap: var(--space-3);
  }
  img {
    width: 100%;
    height: auto;
    border: 1px solid var(--line);
    border-radius: var(--radius-s);
    background: #fff;
  }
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
