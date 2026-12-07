<script lang="ts">
  import Icon from '#lib/components/Icon.svelte';

  let { items }: { items: readonly string[] } = $props();
</script>

<ul>
  {#each items as item}<li><Icon name="check" size={18} /><span>{item}</span></li>{/each}
</ul>

<style>
  ul {
    display: flex;
    flex-direction: column;
    gap: 14px;
    margin-top: 28px;
    color: var(--accent-text);
  }

  li {
    display: flex;
    gap: 12px;
    line-height: 21px;
  }

  li :global(svg) {
    margin-top: 2px;
  }

  span {
    color: var(--text-secondary);
  }
</style>
