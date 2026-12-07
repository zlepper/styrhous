<script lang="ts">
  import { page } from '$app/state';
  import ErrorMessage from '#lib/site/ErrorMessage.svelte';
  import SiteShell from '#lib/site/SiteShell.svelte';
</script>

<SiteShell>
  {#if page.status === 404}
    <ErrorMessage />
  {:else}
    <ErrorMessage title="Something went wrong" message="Reload the page to try again." />
  {/if}
</SiteShell>
