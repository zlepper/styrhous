<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';

  let { children }: { children: Snippet } = $props();
</script>

<span>
  {@render children()}
  <Icon name="chevron-down" />
</span>

<style>
  span {
    position: relative;
    display: block;
    min-width: 0;
    color: var(--text-muted);
  }

  span :global(select) {
    padding-right: 38px;
    appearance: none;
    text-overflow: ellipsis;
  }

  span :global(svg) {
    position: absolute;
    top: calc(50% - 8px);
    right: 14px;
    pointer-events: none;
  }
</style>
