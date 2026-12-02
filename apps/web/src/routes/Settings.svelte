<script lang="ts">
  import { parseStatusResponse, VERSION, type StatusResponse } from "@unpile/core";
  import { onMount } from "svelte";
  import { deleteEverything } from "../lib/account.ts";
  import { getConfig, signedJson } from "../lib/api.ts";
  import { BackupError, exportBackup, importBackup } from "../lib/backup.ts";
  import {
    getIdentity,
    getSettings,
    updateSettings,
    type DigestSetting,
    type OcrLangs,
  } from "../lib/db.ts";
  import { ensureLocalIdentity, markCodeSaved } from "../lib/identity.ts";
  import { IntakeError, refreshIntakeAddress, turnOnIntake } from "../lib/intake.ts";
  import {
    enableNotifications,
    notificationsOn,
    pushAvailability,
    PushError,
    type PushAvailability,
  } from "../lib/push.ts";
  import { sendTestNotification, syncReminders } from "../lib/reminders.ts";
  import { fmt, S } from "../lib/strings.ts";
  import { ui } from "../lib/ui.svelte.ts";

  type NotifyState = "loading" | "off" | "on" | "turning-on" | "not-configured";
  type EmailState = "off" | "creating" | "on" | "not-configured";

  let availability: PushAvailability | null = $state(null);
  let notify: NotifyState = $state("loading");
  let notifyError = $state("");
  let testSent = $state(false);
  let reminderDays: number[] = $state([3]);
  let autoReminders = $state(true);
  let digest: DigestSetting = $state("sun18");

  let email: EmailState = $state("off");
  let emailError = $state("");
  let addressCopied = $state(false);

  let ocrLangs: OcrLangs = $state("eng+deu");
  let privateMode = $state(false);

  let code = $state<string | null>(null);
  let codeSaved = $state(false);

  let backupMessage = $state("");
  let importInput: HTMLInputElement | undefined = $state();

  let storage = $state<{ mb: string | null; persistent: boolean | null }>({
    mb: null,
    persistent: null,
  });
  let ai = $state<StatusResponse["ai"] | "private" | "not-yet" | "unavailable" | null>(null);

  let deleteDialog: HTMLDialogElement | undefined = $state();
  let deleteError = $state("");

  onMount(() => {
    void (async () => {
      const settings = await getSettings();
      ocrLangs = settings.ocrLangs;
      privateMode = settings.privateMode;
      reminderDays = settings.reminderDays;
      autoReminders = settings.autoReminders;
      digest = settings.digest;
      ui.intakeAddress = settings.intakeAddress;
      email = settings.intakeAddress === null ? "off" : "on";
      void refreshIntakeAddress()
        .then((address) => {
          ui.intakeAddress = address;
          if (address !== null) email = "on";
        })
        .catch(() => undefined);
      void loadStorage();
      void loadAi(settings.privateMode);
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

  async function loadStorage(): Promise<void> {
    try {
      const estimate = await navigator.storage.estimate();
      storage = {
        mb: estimate.usage === undefined ? null : (estimate.usage / 1_048_576).toFixed(1),
        persistent: await navigator.storage.persisted(),
      };
    } catch {
      storage = { mb: null, persistent: null };
    }
  }

  async function loadAi(isPrivate: boolean): Promise<void> {
    if (isPrivate) {
      ai = "private";
      return;
    }
    const identity = await getIdentity();
    if (identity?.registeredAt == null) {
      ai = "not-yet";
      return;
    }
    try {
      ai = (await signedJson("GET", "/api/status", parseStatusResponse)).ai;
    } catch {
      ai = "unavailable";
    }
  }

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

  async function saveReminderSettings(): Promise<void> {
    await updateSettings({
      reminderDays: [...reminderDays].sort((a, b) => b - a),
      autoReminders,
      digest,
    });
    void syncReminders().catch(() => undefined);
  }

  function toggleDay(days: number, on: boolean): void {
    reminderDays = on
      ? [...new Set([...reminderDays, days])]
      : reminderDays.filter((d) => d !== days);
    void saveReminderSettings();
  }

  async function turnOnEmail(): Promise<void> {
    emailError = "";
    email = "creating";
    try {
      ui.intakeAddress = await turnOnIntake();
      email = "on";
    } catch (err) {
      if (err instanceof IntakeError && err.reason === "not_configured") {
        email = "not-configured";
      } else {
        email = "off";
        emailError = S.emailFailed;
      }
    }
  }

  async function copyAddress(): Promise<void> {
    if (ui.intakeAddress === null) return;
    await navigator.clipboard.writeText(ui.intakeAddress);
    addressCopied = true;
  }

  async function saveReading(): Promise<void> {
    await updateSettings({ ocrLangs, privateMode });
    void loadAi(privateMode);
  }

  async function toggleCode(): Promise<void> {
    code = code === null ? (await ensureLocalIdentity()).recoveryCode : null;
  }

  async function saved(): Promise<void> {
    await markCodeSaved();
    codeSaved = true;
  }

  async function exportFile(): Promise<void> {
    backupMessage = "";
    const { blob, name } = await exportBackup();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 10_000);
  }

  async function importFile(): Promise<void> {
    const file = importInput?.files?.[0];
    if (importInput !== undefined) importInput.value = "";
    if (file === undefined) return;
    try {
      await importBackup(file);
      backupMessage = S.backupImported;
      ui.version++;
    } catch (err) {
      backupMessage =
        err instanceof BackupError && err.reason === "wrong_key" ? S.wrongBackup : S.invalidBackup;
    }
  }

  async function confirmDelete(): Promise<void> {
    deleteError = "";
    try {
      await deleteEverything();
      deleteDialog?.close();
      location.replace("/#/");
      location.reload();
    } catch {
      deleteDialog?.close();
      deleteError = S.deleteFailed;
    }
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
  <fieldset>
    <legend>{S.reminderDaysTitle}</legend>
    {#each [[3, S.remind3], [1, S.remind1], [0, S.remind0]] as const as [days, label] (days)}
      <label class="switch">
        <input
          type="checkbox"
          checked={reminderDays.includes(days)}
          onchange={(event) => {
            toggleDay(days, event.currentTarget.checked);
          }}
        />
        <span>{label}</span>
      </label>
    {/each}
  </fieldset>
  <label class="switch">
    <input type="checkbox" bind:checked={autoReminders} onchange={saveReminderSettings} />
    <span>{S.autoReminders}</span>
  </label>
  <label class="field-label" for="digest">{S.digestTitle}</label>
  <select id="digest" bind:value={digest} onchange={saveReminderSettings}>
    <option value="sun18">{S.digestSun}</option>
    <option value="mon08">{S.digestMon}</option>
    <option value="off">{S.digestOff}</option>
  </select>
</section>

<section class="card stack" aria-labelledby="email-title">
  <h2 id="email-title">{S.emailTitle}</h2>
  {#if email === "on" && ui.intakeAddress !== null}
    <p>{S.emailExplain}</p>
    <p class="code" data-testid="intake-address">{ui.intakeAddress}</p>
    <button class="btn" type="button" onclick={copyAddress}>
      {addressCopied ? S.copied : S.copy}
    </button>
  {:else if email === "creating"}
    <p role="status">{S.emailCreating}</p>
  {:else if email === "not-configured"}
    <p>{S.emailNotSetUp}</p>
  {:else}
    <p>{S.emailOff}</p>
    <button class="btn primary" type="button" onclick={turnOnEmail}>{S.emailTurnOn}</button>
  {/if}
  {#if emailError !== ""}
    <p class="error" role="alert">{emailError}</p>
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

<section class="card stack" aria-labelledby="backup-title">
  <h2 id="backup-title">{S.backupTitle}</h2>
  <p class="hint">{S.backupNote}</p>
  <div class="row">
    <button class="btn" type="button" onclick={exportFile}>{S.exportBackup}</button>
    <button class="btn" type="button" onclick={() => importInput?.click()}>{S.importBackup}</button>
  </div>
  <input
    bind:this={importInput}
    class="sr-only"
    type="file"
    accept=".unpile,application/octet-stream"
    tabindex="-1"
    aria-hidden="true"
    data-testid="backup-input"
    onchange={importFile}
  />
  {#if backupMessage !== ""}<p role="status">{backupMessage}</p>{/if}
</section>

<section class="card stack" aria-labelledby="storage-title">
  <h2 id="storage-title">{S.storageTitle}</h2>
  {#if storage.mb === null}
    <p>{S.storageUnknown}</p>
  {:else}
    <p>{fmt(S.storageUsed, { mb: storage.mb })}</p>
    <p>{storage.persistent === true ? S.storagePersistent : S.storageNotPersistent}</p>
  {/if}
</section>

<section class="card stack" aria-labelledby="ai-title">
  <h2 id="ai-title">{S.aiTitle}</h2>
  {#if ai === null}
    <p role="status">{S.loading}</p>
  {:else if ai === "private"}
    <p>{S.aiPrivate}</p>
  {:else if ai === "not-yet"}
    <p>{S.aiNotYet}</p>
  {:else if ai === "unavailable"}
    <p>{S.aiUnavailable}</p>
  {:else if ai.state === "paused"}
    <p>{S.aiPausedStatus}</p>
  {:else if ai.state === "low"}
    <p>{fmt(S.aiLow, { n: ai.deviceDocsLeft })}</p>
  {:else}
    <p>{fmt(S.aiOk, { n: ai.deviceDocsLeft })}</p>
  {/if}
</section>

<section class="card stack" aria-labelledby="delete-title">
  <h2 id="delete-title">{S.deleteTitle}</h2>
  <p>{S.deleteExplain}</p>
  <button class="btn danger" type="button" onclick={() => deleteDialog?.showModal()}>
    {S.deleteEverything}
  </button>
  {#if deleteError !== ""}<p class="error" role="alert">{deleteError}</p>{/if}
</section>

<section class="card stack" aria-labelledby="about-title">
  <h2 id="about-title">{S.aboutTitle}</h2>
  <p>{fmt(S.aboutVersion, { version: VERSION })}</p>
  <p><a href={S.sourceUrl}>{S.sourceCode}</a> · <a href="#/privacy">{S.privacy}</a></p>
</section>

<dialog bind:this={deleteDialog} class="confirm" aria-labelledby="delete-confirm">
  <p id="delete-confirm">{S.deleteEverythingConfirm}</p>
  <div class="row">
    <button class="btn danger" type="button" onclick={confirmDelete}>{S.deleteEverything}</button>
    <button class="btn" type="button" onclick={() => deleteDialog?.close()}>{S.cancel}</button>
  </div>
</dialog>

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
  fieldset {
    border: none;
    margin: 0;
    padding: 0;
  }
  legend {
    font-weight: 600;
    padding: 0;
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
