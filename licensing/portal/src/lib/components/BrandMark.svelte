<script lang="ts">
  let { size = 28, detailed = false }: { size?: number; detailed?: boolean } = $props();

  const handles = [
    [128, 47],
    [198, 87],
    [198, 169],
    [128, 209],
    [58, 169],
    [58, 87]
  ];
</script>

<svg width={size} height={size} viewBox="0 0 256 256" aria-hidden="true">
  <rect class="tile" width="256" height="256" rx="52" />
  <circle class="line" cx="128" cy="128" r="70" stroke-width="18" />
  <circle class="dot" cx="128" cy="128" r="22" />
  {#if detailed}
    {#each handles as [cx, cy]}<circle class="dot" {cx} {cy} r="13" />{/each}
  {/if}
  <path
    class="line"
    stroke-width="12"
    stroke-linecap="round"
    d="M128 69v37M178 98l-32 19M178 158l-32-19M128 187v-37M78 158l32-19M78 98l32 19"
  />
</svg>

<style>
  svg {
    flex: none;
  }

  .tile {
    fill: var(--accent-fill);
  }

  .dot {
    fill: var(--text-on-fill);
  }

  .line {
    fill: none;
    stroke: var(--text-on-fill);
  }
</style>
