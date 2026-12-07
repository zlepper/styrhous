<script lang="ts">
  import SiteShell from '#lib/site/SiteShell.svelte';

  let { children } = $props();
</script>

<SiteShell>{@render children()}</SiteShell>
