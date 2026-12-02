<script lang="ts">
  import { S } from "../lib/strings.ts";
</script>

<section class="empty" aria-labelledby="empty-title">
  <svg class="art" viewBox="0 0 120 96" aria-hidden="true">
    <rect x="30" y="22" width="56" height="68" rx="6" class="sheet3" transform="rotate(-8 58 56)" />
    <rect x="32" y="16" width="56" height="68" rx="6" class="sheet2" transform="rotate(5 60 50)" />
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
</section>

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
  h1 {
    font-size: var(--text-title);
    margin-top: var(--space-4);
  }
  p {
    color: var(--ink-2);
    max-width: 32ch;
    margin: var(--space-2) auto 0;
  }
</style>
