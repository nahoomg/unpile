<script lang="ts">
  let { text, pct }: { text: string; pct: number } = $props();
</script>

<div class="card progress" role="status" aria-live="polite">
  <p data-testid="progress-text">{text}</p>
  <div class="bar" aria-hidden="true"><span style:width={`${pct}%`}></span></div>
</div>

<style>
  .progress {
    margin: var(--space-3) 0;
  }
  p {
    margin: 0 0 var(--space-2);
  }
  .bar {
    height: 6px;
    border-radius: var(--radius-pill);
    background: var(--surface-2);
    overflow: hidden;
  }
  .bar span {
    display: block;
    height: 100%;
    background: var(--accent);
    transition: width var(--transition);
  }
</style>
