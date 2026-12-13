<script lang="ts">
  import type { ItemField, ItemFieldKey } from "@unpile/core";
  import { copyValue, dueDateOf, formatAmount, formatLongDate } from "../lib/format.ts";
  import { S } from "../lib/strings.ts";

  let {
    fieldKey,
    field,
    label,
    active,
    onSelect,
    onConfirm,
    onEdit,
  }: {
    fieldKey: ItemFieldKey;
    field: ItemField;
    label: string;
    active: boolean;
    onSelect: () => void;
    onConfirm: () => void;
    onEdit: (value: string) => void;
  } = $props();

  let copied = $state(false);
  let editing = $state(false);
  let draft = $state("");

  const display = $derived.by(() => {
    if (fieldKey === "amount") return formatAmount(field.value, field.currency);
    if (fieldKey === "dueDate") {
      const date = dueDateOf(field);
      return date === null ? field.value : formatLongDate(date);
    }
    return field.value;
  });

  const statusText = $derived(
    {
      verified: S.statusVerified,
      needs_check: S.statusNeedsCheck,
      suggested: S.statusSuggested,
      confirmed: S.statusConfirmed,
      edited: S.statusEdited,
    }[field.status],
  );

  const reasonText = $derived(
    field.status !== "needs_check" || field.reason === undefined
      ? null
      : {
          quote_not_found: S.reasonQuoteNotFound,
          value_mismatch: S.reasonValueMismatch,
          ambiguous_date: S.reasonAmbiguousDate,
          out_of_range: S.reasonOutOfRange,
          bad_checksum: S.reasonBadChecksum,
          unparsable: S.reasonUnparsable,
        }[field.reason],
  );

  const copyable = $derived(
    fieldKey === "amount" || fieldKey === "iban" || fieldKey === "reference",
  );
  const trusted = $derived(
    field.status === "verified" || field.status === "confirmed" || field.status === "edited",
  );

  async function copy(): Promise<void> {
    await navigator.clipboard.writeText(copyValue(fieldKey, field));
    copied = true;
    setTimeout(() => {
      copied = false;
    }, 2000);
  }

  function startEdit(): void {
    draft = field.value;
    editing = true;
  }

  function save(event: SubmitEvent): void {
    event.preventDefault();
    editing = false;
    if (draft.trim() !== "" && draft.trim() !== field.value) onEdit(draft);
  }
</script>

<div class="field" class:active data-testid={`field-${fieldKey}`}>
  <button class="value" type="button" onclick={onSelect} aria-pressed={active}>
    <span class="label">{label}</span>
    <span class="text num">{display}</span>
  </button>
  <span class="badge {field.status}">{statusText}</span>
  {#if reasonText !== null}<p class="reason">{reasonText}</p>{/if}
  <div class="actions">
    {#if copyable}
      <button class="btn small" type="button" onclick={copy}>{copied ? S.copied : S.copy}</button>
    {/if}
    {#if !trusted}
      <button class="btn small" type="button" onclick={onConfirm}>{S.confirm}</button>
      <button class="btn small" type="button" onclick={startEdit}>{S.edit}</button>
    {/if}
  </div>
  {#if editing}
    <form class="edit" onsubmit={save}>
      <label class="sr-only" for={`edit-${fieldKey}`}>{label}</label>
      <input id={`edit-${fieldKey}`} bind:value={draft} />
      <button class="btn small primary" type="submit">{S.save}</button>
    </form>
  {/if}
</div>

<style>
  .field {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: var(--space-1) var(--space-2);
    align-items: center;
    padding: var(--space-3) 0;
    border-bottom: 1px solid var(--line);
  }
  .field.active .value {
    outline: 2px solid var(--highlight-line);
    outline-offset: 2px;
  }
  .value {
    display: grid;
    text-align: left;
    background: none;
    border: none;
    padding: var(--space-1);
    border-radius: var(--radius-s);
    cursor: pointer;
    min-height: var(--tap);
  }
  .label {
    color: var(--ink-2);
    font-size: var(--text-small);
  }
  .text {
    font-weight: 600;
    overflow-wrap: anywhere;
  }
  .badge {
    font-size: var(--text-small);
    font-weight: 600;
    border-radius: var(--radius-pill);
    padding: 2px var(--space-2);
    justify-self: end;
    text-align: right;
  }
  .badge.verified,
  .badge.confirmed,
  .badge.edited {
    color: var(--ok);
    background: var(--ok-bg);
  }
  .badge.needs_check,
  .badge.suggested {
    color: var(--check);
    background: var(--check-bg);
  }
  .reason {
    grid-column: 1 / -1;
    margin: 0;
    color: var(--check);
    font-size: var(--text-small);
  }
  .actions {
    grid-column: 1 / -1;
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }
  .actions:empty {
    display: none;
  }
  .edit {
    grid-column: 1 / -1;
    display: flex;
    gap: var(--space-2);
  }
  .edit input {
    flex: 1;
    min-height: var(--tap);
    padding: 0 var(--space-3);
    border: 1px solid var(--line);
    border-radius: var(--radius-s);
    background: var(--surface);
  }
</style>
