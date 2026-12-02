<script lang="ts">
  import type { Item } from "@unpile/core";
  import { dueDateOf, formatAmount, formatDue } from "../lib/format.ts";
  import { fmt, S } from "../lib/strings.ts";

  let { item }: { item: Item } = $props();

  const headline = $derived(
    item.kind === "pay" && item.fields.payee !== undefined ? item.fields.payee.value : item.title,
  );
  const amount = $derived(
    item.fields.amount === undefined
      ? null
      : formatAmount(item.fields.amount.value, item.fields.amount.currency),
  );
  const due = $derived.by(() => {
    const date = dueDateOf(item.fields.dueDate);
    return date === null ? null : formatDue(date);
  });
  const needsCheck = $derived(
    Object.values(item.fields).some((f) => f.status === "needs_check" || f.status === "suggested"),
  );
</script>

<a class="card item-card" href={`#/item/${item.id}`} data-testid="item-card">
  <span class="line1">
    <span class="headline">{headline}</span>
    {#if amount !== null}<span class="amount num">{amount}</span>{/if}
  </span>
  {#if item.kind !== "pay" && item.fields.payee !== undefined}
    <span class="sub">{item.fields.payee.value}</span>
  {/if}
  <span class="line2">
    {#if item.noAction}
      <span>{S.noActionNeeded}</span>
    {:else if due !== null}
      <span class="due">{due}</span>
    {/if}
    {#if !item.noAction}
      {#if needsCheck}
        <span class="badge check"><span aria-hidden="true">⚠</span> {S.pleaseCheck}</span>
      {:else}
        <span class="badge ok"><span aria-hidden="true">✓</span> {S.allChecked}</span>
      {/if}
    {/if}
    {#if item.docIds.length > 1}
      <span class="letters">{fmt(S.mergedLetters, { n: item.docIds.length })}</span>
    {/if}
    {#if item.mode === "basic"}<span class="mode">{S.readOnDevice}</span>{/if}
  </span>
</a>

<style>
  .item-card {
    display: grid;
    gap: var(--space-1);
    color: var(--ink);
    text-decoration: none;
    margin-bottom: var(--space-2);
    min-height: var(--tap);
  }
  .item-card:hover {
    background: var(--surface-2);
  }
  .line1 {
    display: flex;
    justify-content: space-between;
    gap: var(--space-3);
    font-weight: 600;
  }
  .headline {
    overflow-wrap: anywhere;
  }
  .amount {
    white-space: nowrap;
  }
  .sub {
    color: var(--ink-2);
  }
  .line2 {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1) var(--space-3);
    align-items: center;
    color: var(--ink-2);
    font-size: var(--text-small);
  }
  .badge {
    border-radius: var(--radius-pill);
    padding: 0 var(--space-2);
    font-weight: 600;
  }
  .badge.ok {
    color: var(--ok);
    background: var(--ok-bg);
  }
  .badge.check {
    color: var(--check);
    background: var(--check-bg);
  }
</style>
