<script lang="ts">
  import {
    dueDateOf,
    formatAmount,
    formatLongDate,
    formatReceived,
    historyText,
    relativeHint,
  } from "../lib/format.ts";
  import type { Item as ItemModel, ItemField, ItemFieldKey } from "@unpile/core";
  import DocumentView from "../components/DocumentView.svelte";
  import FieldRow from "../components/FieldRow.svelte";
  import PageViewer from "../components/PageViewer.svelte";
  import ReminderSheet from "../components/ReminderSheet.svelte";
  import { downloadCalendar } from "../lib/calendar.ts";
  import { getSettings } from "../lib/db.ts";
  import { appEnv } from "../lib/env.ts";
  import {
    confirmField,
    deleteItem,
    dismissIbanWarning,
    editField,
    markDone,
    reopen,
  } from "../lib/flow.ts";
  import { getItem } from "../lib/items-store.ts";
  import { navigate } from "../lib/router.ts";
  import { getDocument } from "../lib/store.ts";
  import { fmt, S } from "../lib/strings.ts";
  import type { DocumentRecord } from "../lib/types.ts";
  import { hooks, ui } from "../lib/ui.svelte.ts";

  let { id }: { id: string } = $props();

  // Raw, not deep-reactive: the item goes back to IndexedDB, which can't clone proxies.
  let item = $state.raw<ItemModel | null>(null);
  let docs: DocumentRecord[] = $state.raw([]);
  let loaded = $state(false);
  let activeKey = $state<ItemFieldKey | null>(null);
  let pulse = $state(0);
  let confirmDialog: HTMLDialogElement | undefined = $state();
  let remindOpen = $state(false);
  let calendarNote = $state("");

  async function addToCalendar(): Promise<void> {
    if (item === null) return;
    const days = (await getSettings()).reminderDays[0] ?? 3;
    calendarNote = downloadCalendar(item, days) ? "" : S.calendarNoDate;
  }

  $effect(() => {
    const itemId = id;
    const version = ui.version;
    void (async () => {
      const found = await getItem(itemId);
      const list = found === null ? [] : await Promise.all(found.docIds.map(getDocument));
      if (version !== ui.version || itemId !== id) return;
      item = found;
      docs = list.filter((d): d is DocumentRecord => d !== null);
      loaded = true;
    })();
  });

  const FIELD_ORDER: Array<[ItemFieldKey, string]> = [
    ["amount", S.fieldAmount],
    ["dueDate", S.fieldDueDate],
    ["iban", S.fieldIban],
    ["reference", S.fieldReference],
  ];

  const due = $derived(item === null ? null : dueDateOf(item.fields.dueDate));
  const active: ItemField | null = $derived(
    item === null || activeKey === null ? null : (item.fields[activeKey] ?? null),
  );
  const payee = $derived(item?.fields.payee);
  const payeeTrusted = $derived(
    payee === undefined ||
      payee.status === "verified" ||
      payee.status === "confirmed" ||
      payee.status === "edited",
  );

  async function update(next: Promise<ItemModel>): Promise<void> {
    item = await next;
    hooks.changed();
  }

  function select(key: ItemFieldKey): void {
    activeKey = key;
    pulse++;
  }

  async function remove(): Promise<void> {
    if (item === null) return;
    confirmDialog?.close();
    await deleteItem(item, appEnv);
    hooks.changed();
    navigate({ name: "home" });
  }
</script>

{#if !loaded}
  <div class="skeleton" aria-busy="true"></div>
{:else if item === null}
  <p role="alert">{S.itemMissing}</p>
  <p><a href="#/">{S.backToList}</a></p>
{:else}
  {@const current = item}
  <article class="item">
    <header class="head">
      <h1>{current.title}</h1>
      {#if payee !== undefined}
        <p class="payee">
          {payee.value}
          {#if !payeeTrusted}<span class="badge check">{S.statusNeedsCheck}</span>{/if}
        </p>
      {/if}
      {#if current.fields.amount !== undefined}
        <p class="amount num">
          {formatAmount(current.fields.amount.value, current.fields.amount.currency)}
        </p>
      {/if}
      {#if due !== null}
        <p class="due">{formatLongDate(due)} · {relativeHint(due)}</p>
      {/if}
      {#if current.mode === "basic"}
        <p class="mode">{S.readOnDevice}</p>
      {:else if current.mode === "sample"}
        <p class="mode">{S.sampleLabel}</p>
      {/if}
    </header>

    {#if current.ibanWarning !== null && !current.ibanWarning.dismissed}
      <div class="banner warn" role="alert">
        <p>
          {fmt(S.ibanWarning, {
            sender: payee?.value ?? current.title,
            last4: current.ibanWarning.previousLast4,
          })}
        </p>
        <button
          class="btn small"
          type="button"
          onclick={() => update(dismissIbanWarning(current, appEnv))}
        >
          {S.dismiss}
        </button>
      </div>
    {/if}

    <section class="fields" aria-label={S.fieldAmount}>
      {#each FIELD_ORDER as [key, label] (key)}
        {@const field = current.fields[key]}
        {#if field !== undefined}
          <FieldRow
            fieldKey={key}
            {field}
            {label}
            active={activeKey === key}
            onSelect={() => {
              select(key);
            }}
            onConfirm={() => update(confirmField(current, key, appEnv))}
            onEdit={(value: string) => update(editField(current, key, value, appEnv))}
          />
        {/if}
      {/each}
    </section>

    {#if current.summary !== "" && current.mode !== "basic"}
      <section class="summary">
        <h2>{S.summaryAi}</h2>
        <p data-testid="summary">{current.summary}</p>
      </section>
    {/if}

    <PageViewer {docs} {active} {pulse} />

    <section class="letters">
      <h2>{S.lettersTitle}</h2>
      <ul>
        {#each docs as doc (doc.id)}
          <li>
            {fmt(S.letterReceived, { date: formatReceived(doc.receivedAt) })}
            <DocumentView {doc} />
          </li>
        {/each}
        {#each current.history.filter((h) => h.kind !== "letter_added") as entry, i (i)}
          <li>{historyText(entry)}</li>
        {/each}
      </ul>
    </section>

    <div class="actions">
      {#if current.state === "open"}
        <button class="btn primary" type="button" onclick={() => update(markDone(current, appEnv))}>
          {S.markDone}
        </button>
      {:else}
        <button class="btn" type="button" onclick={() => update(reopen(current, appEnv))}>
          {S.reopen}
        </button>
      {/if}
      {#if current.state === "open" && due !== null}
        <button
          class="btn"
          type="button"
          onclick={() => {
            remindOpen = true;
          }}
        >
          {S.remindMe}
        </button>
        <button class="btn" type="button" onclick={addToCalendar}>{S.addToCalendar}</button>
      {/if}
      <button class="btn danger" type="button" onclick={() => confirmDialog?.showModal()}>
        {S.delete}
      </button>
    </div>
  </article>

  {#if calendarNote !== ""}<p role="status">{calendarNote}</p>{/if}
  <ReminderSheet item={current} bind:open={remindOpen} />

  <dialog bind:this={confirmDialog} class="confirm" aria-labelledby="confirm-title">
    <p id="confirm-title">{S.deleteConfirm}</p>
    <div class="actions">
      <button class="btn danger" type="button" onclick={remove}>{S.deleteYes}</button>
      <button class="btn" type="button" onclick={() => confirmDialog?.close()}>{S.cancel}</button>
    </div>
  </dialog>
{/if}

<style>
  .skeleton {
    height: 240px;
    margin-top: var(--space-4);
    border-radius: var(--radius-m);
    background: var(--surface-2);
  }
  .item {
    display: grid;
    gap: var(--space-4);
    padding-top: var(--space-2);
  }
  .head h1 {
    font-size: var(--text-title);
  }
  .head p {
    margin: var(--space-1) 0 0;
  }
  .payee {
    color: var(--ink-2);
  }
  .amount {
    font-size: 28px;
    font-weight: 700;
  }
  .due {
    font-weight: 600;
  }
  .mode {
    color: var(--check);
    font-size: var(--text-small);
  }
  .badge.check {
    color: var(--check);
    background: var(--check-bg);
    border-radius: var(--radius-pill);
    padding: 0 var(--space-2);
    font-size: var(--text-small);
  }
  .fields {
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--radius-m);
    padding: 0 var(--space-4);
  }
  h2 {
    font-size: 17px;
    margin-bottom: var(--space-2);
  }
  .summary p {
    margin: 0;
  }
  .letters ul {
    margin: 0;
    padding-left: var(--space-5);
    color: var(--ink-2);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }
  .confirm {
    border: none;
    border-radius: var(--radius-m);
    padding: var(--space-5);
    background: var(--surface);
    color: var(--ink);
    max-width: min(90vw, 420px);
  }
  .confirm::backdrop {
    background: rgba(0, 0, 0, 0.4);
  }
</style>
