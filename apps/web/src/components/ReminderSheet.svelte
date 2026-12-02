<script lang="ts">
  import type { Item } from "@unpile/core";
  import { downloadCalendar } from "../lib/calendar.ts";
  import { getConfig } from "../lib/api.ts";
  import { getSettings, type LocalReminder } from "../lib/db.ts";
  import { pushAvailability } from "../lib/push.ts";
  import { remindersFor, setItemReminder } from "../lib/reminders.ts";
  import { fmt, S } from "../lib/strings.ts";

  let { item, open = $bindable(false) }: { item: Item; open: boolean } = $props();

  let dialog: HTMLDialogElement | undefined = $state();
  let reason: string | null = $state(null);
  let ready = $state(false);
  let picked = $state("");
  let message = $state("");
  let scheduled: LocalReminder[] = $state([]);

  const when = new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

  $effect(() => {
    if (dialog === undefined) return;
    if (open && !dialog.open) {
      dialog.showModal();
      void prepare();
    }
    if (!open && dialog.open) dialog.close();
  });

  async function prepare(): Promise<void> {
    message = "";
    ready = false;
    scheduled = await remindersFor(item.id);
    const availability = await pushAvailability();
    if (availability === "ios-install") reason = S.remindIosInstall;
    else if (availability === "denied") reason = S.remindDenied;
    else if (availability === "unsupported") reason = S.notificationsUnsupported;
    else if ((await getSettings()).push === null) reason = S.remindNeedsNotifications;
    else {
      try {
        reason = (await getConfig()).vapidPublicKey === "" ? S.remindNotConfigured : null;
      } catch {
        reason = S.remindNeedsNotifications;
      }
    }
    ready = true;
  }

  async function remind(value: number | Date): Promise<void> {
    const reminder = await setItemReminder(item, value);
    if (reminder === null) {
      message = S.remindPast;
      return;
    }
    scheduled = await remindersFor(item.id);
    message = fmt(S.remindScheduled, { when: when.format(reminder.sendAt * 1000) });
  }

  async function calendar(): Promise<void> {
    const days = (await getSettings()).reminderDays[0] ?? 3;
    if (!downloadCalendar(item, days)) message = S.calendarNoDate;
  }

  function pick(event: SubmitEvent): void {
    event.preventDefault();
    if (picked === "") return;
    void remind(new Date(picked));
  }
</script>

<dialog
  bind:this={dialog}
  class="sheet"
  aria-labelledby="remind-title"
  onclose={() => {
    open = false;
  }}
>
  <h2 id="remind-title">{S.remindTitle}</h2>
  {#if ready}
    {#if reason !== null}
      <p>{reason}</p>
    {:else}
      <div class="choices">
        <button class="btn" type="button" onclick={() => remind(3)}>{S.remind3}</button>
        <button class="btn" type="button" onclick={() => remind(1)}>{S.remind1}</button>
        <button class="btn" type="button" onclick={() => remind(0)}>{S.remind0}</button>
      </div>
      <form class="pick" onsubmit={pick}>
        <label for="remind-at">{S.remindPick}</label>
        <input id="remind-at" type="datetime-local" bind:value={picked} />
        <button class="btn" type="submit">{S.remindSet}</button>
      </form>
    {/if}
    <button class="btn primary" type="button" onclick={calendar}>{S.addToCalendar}</button>
    {#if message !== ""}<p role="status">{message}</p>{/if}
    {#if scheduled.length > 0}
      <h3>{S.remindersFor}</h3>
      <ul>
        {#each scheduled as r (r.id)}
          <li>{when.format(r.sendAt * 1000)}</li>
        {/each}
      </ul>
    {/if}
  {/if}
  <button
    class="btn cancel"
    type="button"
    onclick={() => {
      open = false;
    }}
  >
    {S.close}
  </button>
</dialog>

<style>
  .sheet {
    width: min(100%, var(--max-width));
    max-width: 100%;
    margin: auto auto 0;
    border: none;
    border-radius: var(--radius-l) var(--radius-l) 0 0;
    padding: var(--space-5) var(--space-4) var(--space-6);
    background: var(--surface);
    color: var(--ink);
    box-shadow: var(--shadow-2);
  }
  .sheet::backdrop {
    background: rgba(0, 0, 0, 0.4);
  }
  h2 {
    font-size: 19px;
    margin-bottom: var(--space-3);
  }
  h3 {
    font-size: 15px;
    margin: var(--space-4) 0 var(--space-1);
  }
  .choices,
  .pick {
    display: grid;
    gap: var(--space-2);
    margin-bottom: var(--space-3);
  }
  .pick input {
    min-height: var(--tap);
    padding: 0 var(--space-3);
    border: 1px solid var(--line);
    border-radius: var(--radius-s);
    background: var(--surface);
  }
  .cancel {
    width: 100%;
    border: none;
    margin-top: var(--space-3);
  }
  ul {
    margin: 0;
    padding-left: var(--space-5);
  }
</style>
