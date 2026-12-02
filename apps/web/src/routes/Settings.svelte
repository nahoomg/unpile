<script lang="ts">
  import { onMount } from "svelte";
  import { getConfig } from "../lib/api.ts";
  import { getIdentity, getSettings, updateSettings, type OcrLangs } from "../lib/db.ts";
  import { ensureLocalIdentity, markCodeSaved } from "../lib/identity.ts";
  import {
    enableNotifications,
    notificationsOn,
    pushAvailability,
    PushError,
    type PushAvailability,
  } from "../lib/push.ts";
  import { sendTestNotification } from "../lib/reminders.ts";
  import { S } from "../lib/strings.ts";

  type NotifyState = "loading" | "off" | "on" | "turning-on" | "not-configured";

  let availability: PushAvailability | null = $state(null);
  let notify: NotifyState = $state("loading");
  let notifyError = $state("");
  let testSent = $state(false);
  let code: string | null = $state(null);
  let codeSaved = $state(false);
  let ocrLangs: OcrLangs = $state("eng+deu");
  let privateMode = $state(false);

  onMount(() => {
    void (async () => {
      const settings = await getSettings();
      ocrLangs = settings.ocrLangs;
      privateMode = settings.privateMode;
      availability = await pushAvailability();
      const identity = await getIdentity();
      codeSaved = identity?.codeSavedAt != null;
      if (await notificationsOn()) {
        notify = "on";
        return;
      }
      try {
        const config = await getConfig();
        notify = config.vapidPublicKey === "" ? "not-configured" : "off";
      } catch {
        notify = "off";
      }
    })();
  });

  async function enable(): Promise<void> {
    notifyError = "";
    notify = "turning-on";
    try {
      await enableNotifications();
      notify = "on";
    } catch (err) {
      availability = await pushAvailability();
      if (err instanceof PushError && err.reason === "not_configured") {
        notify = "not-configured";
        return;
      }
      notify = "off";
      if (err instanceof PushError && err.reason === "denied") notifyError = S.notificationsDenied;
      else if (err instanceof PushError) notifyError = S.notificationsUnsupported;
      else notifyError = S.notificationsFailed;
    }
  }

  async function test(): Promise<void> {
    notifyError = "";
    try {
      await sendTestNotification();
      testSent = true;
    } catch {
      notifyError = S.notificationsFailed;
    }
  }

  async function saveReading(): Promise<void> {
    await updateSettings({ ocrLangs, privateMode });
  }

  async function toggleCode(): Promise<void> {
    code = code === null ? (await ensureLocalIdentity()).recoveryCode : null;
  }

  async function saved(): Promise<void> {
    await markCodeSaved();
    codeSaved = true;
  }
</script>

<h1 class="title">{S.settings}</h1>

<section class="card stack" aria-labelledby="notify-title">
  <h2 id="notify-title">{S.notificationsTitle}</h2>
  {#if availability === null}
    <p role="status">{S.loading}</p>
  {:else if availability === "ios-install"}
    <p>{S.iosInstallTitle}</p>
    <ol>
      {#each S.iosInstallSteps as step (step)}
        <li>{step}</li>
      {/each}
    </ol>
  {:else if availability === "unsupported"}
    <p>{S.notificationsUnsupported}</p>
  {:else if notify === "not-configured"}
    <p>{S.notificationsNotConfigured}</p>
  {:else if notify === "on"}
    <p class="state ok"><span aria-hidden="true">✓</span> {S.notificationsOn}</p>
    <button class="btn" type="button" onclick={test}>{S.sendTestNotification}</button>
    {#if testSent}
      <p role="status">{S.testNotificationSent}</p>
    {/if}
  {:else if notify === "turning-on"}
    <p role="status">{S.notificationsTurningOn}</p>
  {:else if notify === "off"}
    <p>{availability === "denied" ? S.notificationsDenied : S.notificationsOff}</p>
    {#if availability !== "denied"}
      <button class="btn primary" type="button" onclick={enable}>{S.enableNotifications}</button>
    {/if}
  {/if}
  {#if notifyError !== ""}
    <p class="error" role="alert">{notifyError}</p>
  {/if}
</section>

<section class="card stack" aria-labelledby="reading-title">
  <h2 id="reading-title">{S.readingTitle}</h2>
  <label class="field-label" for="ocr-langs">{S.ocrLanguages}</label>
  <select id="ocr-langs" bind:value={ocrLangs} onchange={saveReading}>
    <option value="eng+deu">{S.ocrBoth}</option>
    <option value="eng">{S.ocrEng}</option>
    <option value="deu">{S.ocrDeu}</option>
  </select>
  <label class="switch">
    <input type="checkbox" bind:checked={privateMode} onchange={saveReading} />
    <span>{S.privateMode}</span>
  </label>
  <p class="hint">{S.privateModeExplain}</p>
</section>

<section class="card stack" aria-labelledby="code-title">
  <h2 id="code-title">{S.recoveryTitle}</h2>
  <p>{S.recoveryExplain}</p>
  {#if code !== null}
    <p class="code num" data-testid="recovery-code">{code}</p>
  {/if}
  <div class="row">
    <button class="btn" type="button" onclick={toggleCode} aria-expanded={code !== null}>
      {code === null ? S.showCode : S.hideCode}
    </button>
    {#if code !== null && !codeSaved}
      <button class="btn" type="button" onclick={saved}>{S.savedCode}</button>
    {/if}
  </div>
  {#if codeSaved && code !== null}
    <p role="status">{S.savedCodeDone}</p>
  {/if}
  <p><a href="#/restore">{S.restoreLink}</a></p>
</section>

<style>
  .title {
    font-size: var(--text-title);
    margin: var(--space-4) 0;
  }
  section {
    margin-bottom: var(--space-4);
  }
  h2 {
    font-size: 19px;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }
  .code {
    font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
    font-size: 19px;
    letter-spacing: 0.04em;
    background: var(--surface-2);
    border-radius: var(--radius-s);
    padding: var(--space-3);
    word-break: break-all;
  }
  .state.ok {
    color: var(--ok);
    font-weight: 600;
  }
  .error {
    color: var(--warn);
  }
  .field-label {
    display: block;
    font-weight: 600;
  }
  select {
    min-height: var(--tap);
    padding: 0 var(--space-3);
    border: 1px solid var(--line);
    border-radius: var(--radius-s);
    background: var(--surface);
  }
  .switch {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-height: var(--tap);
    font-weight: 600;
  }
  .switch input {
    width: 24px;
    height: 24px;
  }
  .hint {
    color: var(--ink-2);
    font-size: var(--text-small);
  }
  ol {
    margin: 0;
    padding-left: var(--space-6);
  }
</style>
