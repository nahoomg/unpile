<script lang="ts">
  import type { ItemField } from "@unpile/core";
  import { onDestroy, tick } from "svelte";
  import { pageImages } from "../lib/store.ts";
  import { fmt, S } from "../lib/strings.ts";
  import type { DocumentRecord } from "../lib/types.ts";

  let { docs, active, pulse }: { docs: DocumentRecord[]; active: ItemField | null; pulse: number } =
    $props();

  interface Page {
    docId: string;
    page: number;
    url: string;
  }

  let pages: Page[] = $state([]);
  let host: HTMLElement | undefined = $state();

  $effect(() => {
    const ids = docs.filter((d) => d.hasImages).map((d) => d.id);
    let cancelled = false;
    void Promise.all(ids.map((id) => pageImages(id))).then((lists) => {
      if (cancelled) return;
      for (const p of pages) URL.revokeObjectURL(p.url);
      pages = lists.flatMap((images) =>
        images
          .sort((a, b) => a.page - b.page)
          .map((image) => ({
            docId: image.docId,
            page: image.page,
            url: URL.createObjectURL(image.blob),
          })),
      );
    });
    return () => {
      cancelled = true;
    };
  });

  onDestroy(() => {
    for (const p of pages) URL.revokeObjectURL(p.url);
  });

  // Scroll to the active field's first highlight whenever a field is tapped.
  $effect(() => {
    if (pulse < 0 || active === null || host === undefined) return;
    const target = host;
    void tick().then(() => {
      const box = target.querySelector<HTMLElement>(".hl");
      box?.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  });

  const textDocs = $derived(docs.filter((d) => !d.hasImages));

  function excerpt(
    doc: DocumentRecord,
    field: ItemField,
  ): { before: string; quote: string; after: string } | null {
    if (field.docId !== doc.id || field.span === undefined) return null;
    const [start, end] = field.span;
    const from = Math.max(0, doc.text.lastIndexOf("\n", start - 1) + 1);
    const nl = doc.text.indexOf("\n", end);
    const to = nl < 0 ? doc.text.length : nl;
    return {
      before: doc.text.slice(from, start),
      quote: doc.text.slice(start, end),
      after: doc.text.slice(end, to),
    };
  }
</script>

<div class="viewer" bind:this={host}>
  {#each pages as page (page.url)}
    <div class="page">
      <img src={page.url} alt={fmt(S.pageOf, { n: page.page + 1, total: pages.length })} />
      {#if active !== null && active.docId === page.docId}
        {#key pulse}
          {#each active.boxes.filter((b) => b.page === page.page) as hl, i (i)}
            <div
              class="hl"
              role="img"
              aria-label={fmt(S.highlightOf, { quote: active.quote })}
              data-testid="highlight"
              style:left={`${hl.box[0] * 100}%`}
              style:top={`${hl.box[1] * 100}%`}
              style:width={`${(hl.box[2] - hl.box[0]) * 100}%`}
              style:height={`${(hl.box[3] - hl.box[1]) * 100}%`}
            ></div>
          {/each}
        {/key}
      {/if}
    </div>
  {/each}
  {#each textDocs as doc (doc.id)}
    {@const part = active === null ? null : excerpt(doc, active)}
    {#if part !== null}
      <figure class="excerpt">
        <figcaption>{S.quoteExcerpt}</figcaption>
        <p>{part.before}<mark data-testid="highlight">{part.quote}</mark>{part.after}</p>
      </figure>
    {/if}
  {/each}
</div>

<style>
  .viewer {
    display: grid;
    gap: var(--space-3);
  }
  .page {
    position: relative;
    border: 1px solid var(--line);
    border-radius: var(--radius-s);
    overflow: hidden;
    background: #fff;
  }
  .page img {
    display: block;
    width: 100%;
    height: auto;
  }
  .hl {
    position: absolute;
    margin: -3px;
    padding: 3px;
    box-sizing: content-box;
    background: var(--highlight);
    outline: 2px solid var(--highlight-line);
    border-radius: 4px;
    animation: pulse 1.2s ease-out 2;
  }
  @keyframes pulse {
    0% {
      box-shadow: 0 0 0 0 rgba(255, 196, 0, 0.8);
    }
    100% {
      box-shadow: 0 0 0 12px rgba(255, 196, 0, 0);
    }
  }
  .excerpt {
    margin: 0;
    background: var(--surface-2);
    border-radius: var(--radius-s);
    padding: var(--space-3);
  }
  figcaption {
    font-size: var(--text-small);
    color: var(--ink-2);
  }
  .excerpt p {
    white-space: pre-wrap;
    margin: var(--space-1) 0 0;
  }
  mark {
    background: var(--highlight);
    color: inherit;
    outline: 2px solid var(--highlight-line);
    border-radius: 2px;
  }
</style>
