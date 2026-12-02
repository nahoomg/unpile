<script lang="ts">
  import { S } from "../lib/strings.ts";
</script>

<article class="privacy">
  <h1>{S.privacyTitle}</h1>
  <p>{S.privacyIntro}</p>
  <ol>
    {#each S.privacyPoints as point (point.title)}
      <li>
        <h2>{point.title}</h2>
        <p>{point.text}</p>
      </li>
    {/each}
  </ol>
  <p><a href={S.sourceUrl}>{S.sourceCode}</a></p>
</article>

<style>
  .privacy h1 {
    font-size: var(--text-title);
    margin: var(--space-4) 0 var(--space-2);
  }
  ol {
    padding-left: var(--space-5);
  }
  li {
    margin-bottom: var(--space-4);
  }
  h2 {
    font-size: 17px;
  }
  li p {
    margin: var(--space-1) 0 0;
  }
</style>
