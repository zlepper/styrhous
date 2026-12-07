<script lang="ts">
  import type { Snippet } from 'svelte';
  import SiteFooter from './SiteFooter.svelte';
  import SiteHeader from './SiteHeader.svelte';

  let { children }: { children: Snippet } = $props();
</script>

<SiteHeader />
<main id="main-content" tabindex="-1">
  {@render children()}
</main>
<SiteFooter />
