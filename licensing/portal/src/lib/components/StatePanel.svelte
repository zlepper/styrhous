<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    heading,
    message,
    tone = 'neutral',
    busy = false,
    children
  }: {
    heading: string;
    message?: string;
    /** `error` announces the message. */
    tone?: 'neutral' | 'error';
    busy?: boolean;
    /** Actions below the message. */
    children?: Snippet;
  } = $props();

  const headingId = $props.id();
</script>

<section class="panel" aria-labelledby={headingId} aria-busy={busy || undefined}>
  <h2 id={headingId}>{heading}</h2>
  {#if message}
    <p class:error={tone === 'error'} role={tone === 'error' ? 'alert' : undefined}>{message}</p>
  {/if}
  {#if children}<div class="button-row">{@render children()}</div>{/if}
</section>

<style>
  section {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
    padding: var(--card-inset);
  }

  p {
    max-width: 640px;
    color: var(--text-secondary);
    font-size: 15px;
    line-height: 1.6;
  }

  .error {
    color: var(--danger-text);
  }

  .button-row {
    margin-top: 12px;
  }
</style>
