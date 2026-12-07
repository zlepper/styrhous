<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { Tone } from '#lib/entitlements.js';

  let { tone = 'neutral', children }: { tone?: Tone; children: Snippet } = $props();
</script>

<span class={tone}><i aria-hidden="true"></i>{@render children()}</span>

<style>
  span {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 3px 10px;
    border: 1px solid var(--pill-outline);
    border-radius: var(--radius-pill);
    background: var(--pill-tint);
    color: var(--pill-text);
    font-size: 13px;
    font-weight: 600;
    line-height: 17px;
    white-space: nowrap;
  }

  i {
    width: 6px;
    height: 6px;
    border-radius: var(--radius-pill);
    background: currentColor;
    box-shadow: 0 0 6px currentColor;
  }

  .neutral {
    --pill-outline: var(--divider);
    --pill-tint: var(--control-fill);
    --pill-text: var(--text-secondary);
  }

  .neutral i {
    box-shadow: none;
  }

  .success {
    --pill-outline: var(--success-outline);
    --pill-tint: var(--success-tint);
    --pill-text: var(--success-text);
  }

  .warning {
    --pill-outline: var(--warning-outline);
    --pill-tint: var(--warning-tint);
    --pill-text: var(--warning-text);
  }

  .info {
    --pill-outline: var(--info-outline);
    --pill-tint: var(--info-tint);
    --pill-text: var(--info-text);
  }
</style>
