<script lang="ts">
  import type { Snippet } from 'svelte';

  let { title, description, children }: {
    title: string;
    description?: string;
    /** Controls beside the title. */
    children?: Snippet;
  } = $props();
</script>

<header>
  <div>
    <h1>{title}</h1>
    {#if description}<p>{description}</p>{/if}
  </div>
  {#if children}<div class="controls">{@render children()}</div>{/if}
</header>

<style>
  header {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 20px 16px;
  }

  h1 {
    font-size: clamp(26px, 5vw, 30px);
    letter-spacing: -0.02em;
  }

  p {
    margin-top: 8px;
    color: var(--text-secondary);
    font-size: 15px;
  }

  .controls {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 12px;
    min-width: 0;
  }
</style>
