<script lang="ts">
  import CaptureSheet from "../components/CaptureSheet.svelte";
  import DocumentView from "../components/DocumentView.svelte";
  import ProgressCard from "../components/ProgressCard.svelte";
  import { openCamera, openFilePicker } from "../lib/capture.ts";
  import { addLetter, sampleFile } from "../lib/flow.ts";
  import { listDocuments } from "../lib/store.ts";
  import { fmt, S } from "../lib/strings.ts";
  import type { DocumentRecord } from "../lib/types.ts";
  import { dropFailure, hooks, ui } from "../lib/ui.svelte.ts";

  let sheetOpen = $state(false);
  let docs: DocumentRecord[] = $state([]);
  let loaded = $state(false);

  $effect(() => {
    const version = ui.version;
    void listDocuments().then((list) => {
      if (version !== ui.version) return;
      docs = list;
      loaded = true;
    });
  });

  function read(files: File[], source: "camera" | "file" | "sample" | "email"): void {
    void addLetter(files, source, hooks);
  }

  async function sample(): Promise<void> {
    read([await sampleFile()], "sample");
  }

  const empty = $derived(loaded && docs.length === 0 && ui.progress === null);
</script>

{#if ui.progress !== null}
  <ProgressCard text={ui.progress.text} pct={ui.progress.pct} />
{/if}

{#each ui.failures as failure (failure.id)}
  <div class="card failure" role="alert">
    <p>{failure.message}</p>
    <div class="row">
      <button
        class="btn small"
        type="button"
        onclick={() => {
          dropFailure(failure.id);
          read(failure.files, failure.source);
        }}
      >
        {S.tryAgain}
      </button>
      <button
        class="btn small"
        type="button"
        onclick={() => {
          dropFailure(failure.id);
        }}
      >
        {S.discard}
      </button>
    </div>
  </div>
{/each}

{#if empty}
  <section class="empty" aria-labelledby="empty-title">
    <svg class="art" viewBox="0 0 120 96" aria-hidden="true">
      <rect
        x="30"
        y="22"
        width="56"
        height="68"
        rx="6"
        class="sheet3"
        transform="rotate(-8 58 56)"
      />
      <rect
        x="32"
        y="16"
        width="56"
        height="68"
        rx="6"
        class="sheet2"
        transform="rotate(5 60 50)"
      />
      <rect x="32" y="10" width="56" height="68" rx="6" class="sheet1" />
      <path
        d="M46 44 l10 10 l20 -22"
        fill="none"
        class="tick"
        stroke-width="7"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
    <h1 id="empty-title">{S.emptyTitle}</h1>
    <p>{S.emptyText}</p>
    <div class="empty-actions">
      <button class="btn primary" type="button" onclick={openCamera}>
        {S.takePhoto}
      </button>
      <button class="btn" type="button" onclick={openFilePicker}>{S.chooseFile}</button>
      <button class="btn" type="button" onclick={sample}>{S.trySample}</button>
    </div>
  </section>
{:else if docs.length > 0}
  <h2 class="group">{S.letters}</h2>
  {#each docs as doc (doc.id)}
    <article class="card letter">
      <h3>{doc.source === "sample" ? S.sampleName : doc.name}</h3>
      <p class="meta">
        {doc.pages.length === 1 ? S.onePage : fmt(S.pageCount, { n: doc.pages.length })}
      </p>
      <DocumentView {doc} />
    </article>
  {/each}
{/if}

<button
  class="btn primary fab"
  type="button"
  onclick={() => {
    sheetOpen = true;
  }}
>
  {S.addLetter}
</button>

<CaptureSheet bind:open={sheetOpen} onLetter={read} onSample={sample} />

<style>
  .empty {
    text-align: center;
    padding: var(--space-10) var(--space-4) var(--space-6);
  }
  .art {
    width: 120px;
    height: 96px;
  }
  .sheet1 {
    fill: var(--surface);
    stroke: var(--line);
  }
  .sheet2 {
    fill: var(--surface-2);
    stroke: var(--line);
  }
  .sheet3 {
    fill: var(--line);
  }
  .tick {
    stroke: var(--ok);
  }
  .empty h1 {
    font-size: var(--text-title);
    margin-top: var(--space-4);
  }
  .empty p {
    color: var(--ink-2);
    max-width: 32ch;
    margin: var(--space-2) auto var(--space-5);
  }
  .empty-actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--space-2);
  }
  .group {
    font-size: 17px;
    color: var(--ink-2);
    margin: var(--space-5) 0 var(--space-2);
  }
  .letter {
    margin-bottom: var(--space-3);
  }
  .letter h3 {
    font-size: 17px;
  }
  .meta {
    color: var(--ink-2);
    margin: var(--space-1) 0 var(--space-3);
  }
  .failure {
    margin: var(--space-3) 0;
    border-color: var(--warn);
  }
  .failure p {
    margin: 0 0 var(--space-2);
  }
  .row {
    display: flex;
    gap: var(--space-2);
  }
  .fab {
    position: fixed;
    right: max(var(--space-4), calc((100vw - var(--max-width)) / 2 + var(--space-4)));
    bottom: calc(var(--space-6) + env(safe-area-inset-bottom));
    box-shadow: var(--shadow-2);
    z-index: 4;
  }
</style>
