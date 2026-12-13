<script lang="ts">
  import { CAMERA_INPUT_ID, FILE_INPUT_ID } from "../lib/capture.ts";
  import { classify } from "../lib/reading/pipeline.ts";
  import { fmt, S } from "../lib/strings.ts";

  let {
    open = $bindable(false),
    onLetter,
    onSample,
  }: {
    open: boolean;
    onLetter: (files: File[], source: "camera" | "file") => void;
    onSample: () => void;
  } = $props();

  let dialog: HTMLDialogElement | undefined = $state();
  let camera: HTMLInputElement | undefined = $state();
  let picker: HTMLInputElement | undefined = $state();
  let pages: File[] = $state([]);
  let pageSource: "camera" | "file" = $state("file");

  $effect(() => {
    if (dialog === undefined) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  });

  function close(): void {
    pages = [];
    open = false;
  }

  function allImages(files: File[]): boolean {
    try {
      return files.every((f) => classify(f) === "image");
    } catch {
      return false;
    }
  }

  function picked(source: "camera" | "file", input: HTMLInputElement | undefined): void {
    const files = [...(input?.files ?? [])];
    if (input !== undefined) input.value = "";
    if (files.length === 0) return;
    if (!allImages(files)) {
      // PDFs and files the pipeline rejects go straight through, so errors show on Home.
      const all = [...pages, ...files];
      pages = [];
      open = false;
      onLetter(all, source);
      return;
    }
    pageSource = source;
    pages = [...pages, ...files];
    open = true;
  }

  function finish(): void {
    const all = pages;
    pages = [];
    open = false;
    if (all.length > 0) onLetter(all, pageSource);
  }

  function addPage(): void {
    (pageSource === "camera" ? camera : picker)?.click();
  }
</script>

<dialog bind:this={dialog} class="sheet" aria-labelledby="sheet-title" onclose={close}>
  <h2 id="sheet-title">{S.addLetter}</h2>
  {#if pages.length === 0}
    <div class="choices">
      <button class="btn primary" type="button" onclick={() => camera?.click()}>
        {S.takePhoto}
      </button>
      <button class="btn" type="button" onclick={() => picker?.click()}>{S.chooseFile}</button>
      <button
        class="btn"
        type="button"
        onclick={() => {
          close();
          onSample();
        }}
      >
        {S.trySample}
      </button>
    </div>
  {:else}
    <p role="status">
      {pages.length === 1 ? S.onePageSelected : fmt(S.pagesSelected, { n: pages.length })}
    </p>
    <div class="choices">
      {#if pages.length < 10}
        <button class="btn" type="button" onclick={addPage}>{S.addAnotherPage}</button>
      {/if}
      <button class="btn primary" type="button" onclick={finish}>{S.done}</button>
    </div>
  {/if}
  <button class="btn cancel" type="button" onclick={close}>{S.cancel}</button>
</dialog>

<input
  bind:this={camera}
  id={CAMERA_INPUT_ID}
  class="sr-only"
  type="file"
  accept="image/*"
  capture="environment"
  tabindex="-1"
  aria-hidden="true"
  data-testid="camera-input"
  onchange={() => {
    picked("camera", camera);
  }}
/>
<input
  bind:this={picker}
  id={FILE_INPUT_ID}
  class="sr-only"
  type="file"
  accept="image/*,application/pdf"
  tabindex="-1"
  aria-hidden="true"
  data-testid="file-input"
  onchange={() => {
    picked("file", picker);
  }}
/>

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
    margin-bottom: var(--space-4);
  }
  .choices {
    display: grid;
    gap: var(--space-2);
    margin-bottom: var(--space-3);
  }
  .cancel {
    width: 100%;
    border: none;
  }
</style>
