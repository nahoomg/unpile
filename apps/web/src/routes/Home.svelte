<script lang="ts">
  import { localDate } from "@unpile/core";
  import CaptureSheet from "../components/CaptureSheet.svelte";
  import ItemCard from "../components/ItemCard.svelte";
  import ProgressCard from "../components/ProgressCard.svelte";
  import { openCamera, openFilePicker } from "../lib/capture.ts";
  import { getIdentity } from "../lib/db.ts";
  import { appEnv } from "../lib/env.ts";
  import { addLetter, sampleFile, type Failure } from "../lib/flow.ts";
  import { checkMail, discardMail } from "../lib/intake.ts";
  import { groupItems, type Groups } from "../lib/groups.ts";
  import { listItems } from "../lib/items-store.ts";
  import { fmt, S } from "../lib/strings.ts";
  import type { DocumentSource, Item } from "../lib/types.ts";
  import { applyUpdate, dropFailure, hooks, ui } from "../lib/ui.svelte.ts";

  let sheetOpen = $state(false);
  let items: Item[] = $state([]);
  let loaded = $state(false);
  let needsCodeBanner = $state(false);

  $effect(() => {
    const version = ui.version;
    void (async () => {
      const [list, identity] = await Promise.all([listItems(), getIdentity()]);
      if (version !== ui.version) return;
      items = list;
      needsCodeBanner = identity?.registeredAt != null && identity.codeSavedAt == null;
      loaded = true;
    })();
  });

  const groups: Groups = $derived(groupItems(items, localDate(new Date())));
  const open = $derived(
    groups.overdue.length + groups.thisWeek.length + groups.later.length + groups.noDate.length,
  );
  const sections = $derived(
    [
      { id: "overdue", title: S.overdue, list: groups.overdue },
      { id: "this-week", title: S.thisWeek, list: groups.thisWeek },
      { id: "later", title: S.later, list: groups.later },
      { id: "no-date", title: S.noDate, list: groups.noDate },
    ].filter((s) => s.list.length > 0),
  );

  function read(files: File[], source: DocumentSource): void {
    void addLetter(files, source, hooks, appEnv);
  }

  function retryFailure(failure: Failure): void {
    dropFailure(failure.id);
    if (failure.source === "email") void checkMail(hooks, appEnv).catch(() => undefined);
    else read(failure.files, failure.source);
  }

  function discardFailure(failure: Failure): void {
    dropFailure(failure.id);
    if (failure.mailId !== undefined) void discardMail(failure.mailId).catch(() => undefined);
  }

  async function sample(): Promise<void> {
    read([await sampleFile()], "sample");
  }
</script>

<div class="banners">
  {#if !ui.online}
    <p class="banner" role="status">{S.offline}</p>
  {/if}
  {#if ui.notice === "ai_paused"}
    <p class="banner" role="status">{S.aiPaused}</p>
  {/if}
  {#if ui.updateReady}
    <div class="banner" role="status">
      <span>{S.updateBanner}</span>
      <button class="btn small" type="button" onclick={applyUpdate}>{S.reload}</button>
    </div>
  {/if}
  {#if needsCodeBanner}
    <div class="banner" role="status">
      <span>{S.recoveryBanner}</span>
      <a class="btn small" href="#/settings">{S.saveCode}</a>
    </div>
  {/if}
</div>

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
          retryFailure(failure);
        }}
      >
        {S.tryAgain}
      </button>
      <button
        class="btn small"
        type="button"
        onclick={() => {
          discardFailure(failure);
        }}
      >
        {S.discard}
      </button>
    </div>
  </div>
{/each}

{#if loaded && open === 0 && ui.progress === null}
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
    {#if ui.intakeAddress !== null}
      <p class="forward">{fmt(S.emailForwardHint, { address: ui.intakeAddress })}</p>
    {/if}
    <div class="empty-actions">
      <button class="btn primary" type="button" onclick={openCamera}>{S.takePhoto}</button>
      <button class="btn" type="button" onclick={openFilePicker}>{S.chooseFile}</button>
      <button class="btn" type="button" onclick={sample}>{S.trySample}</button>
    </div>
  </section>
{/if}

{#each sections as section (section.id)}
  <section aria-labelledby={`group-${section.id}`}>
    <h2 class="group" id={`group-${section.id}`}>{section.title}</h2>
    {#each section.list as item (item.id)}
      <ItemCard {item} />
    {/each}
  </section>
{/each}

{#if groups.done.length > 0}
  <details class="done">
    <summary>{fmt(S.doneGroup, { n: groups.done.length })}</summary>
    {#each groups.done as item (item.id)}
      <ItemCard {item} />
    {/each}
  </details>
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
  .banners {
    display: grid;
    gap: var(--space-2);
    margin-top: var(--space-2);
  }
  .banners .banner {
    margin: 0;
  }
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
  .forward {
    overflow-wrap: anywhere;
  }
  .empty-actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--space-2);
  }
  .group {
    font-size: 15px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--ink-2);
    margin: var(--space-5) 0 var(--space-2);
  }
  .done {
    margin-top: var(--space-5);
  }
  .done summary {
    cursor: pointer;
    min-height: var(--tap);
    display: flex;
    align-items: center;
    font-weight: 600;
    color: var(--ink-2);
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
