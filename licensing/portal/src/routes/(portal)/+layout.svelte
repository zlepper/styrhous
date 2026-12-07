<script lang="ts">
  import { onMount } from 'svelte';
  import BrandLink from '#lib/components/BrandLink.svelte';
  import LegalFooter from '#lib/components/LegalFooter.svelte';
  import PortalHeader from '#lib/components/PortalHeader.svelte';
  import { PortalSession, setPortalSession } from '#lib/session.svelte.js';

  let { children } = $props();

  const session = setPortalSession(new PortalSession());
  onMount(() => void session.load());
</script>

<svelte:head>
  <meta name="robots" content="noindex" />
</svelte:head>

<div class="shell">
  {#if session.signInShown}
    <header class="container">
      <BrandLink />
      <a href="/#download">Get the desktop app</a>
    </header>
  {:else}
    <PortalHeader />
  {/if}
  <main id="main-content" class="container" tabindex="-1">
    {@render children()}
  </main>
  <LegalFooter />
</div>

<style>
  .shell {
    --page-width: 1120px;

    display: flex;
    flex-direction: column;
    min-height: 100dvh;
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    min-height: 72px;
  }

  header a[href='/#download'] {
    color: var(--text-secondary);
    font-size: 14px;
    font-weight: 500;
  }

  header a[href='/#download']:hover {
    color: var(--text-primary);
  }

  main {
    display: flex;
    flex: 1 0 auto;
    flex-direction: column;
    gap: 24px;
    padding-block: clamp(32px, 5vw, 48px) clamp(56px, 8vw, 96px);
  }
</style>
