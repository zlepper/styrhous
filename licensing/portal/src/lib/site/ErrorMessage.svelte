<script lang="ts">
  let {
    title = 'Page not found',
    message = 'The page may have moved, or the link is wrong.'
  }: { title?: string; message?: string } = $props();
</script>

<svelte:head><title>{title} · Styrhous</title></svelte:head>

<section class="container">
  <h1>{title}</h1>
  <p>{message}</p>
  <a class="button primary large" href="/">Go to the front page</a>
</section>

<style>
  section {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 24px;
    padding-block: var(--section-space);
    text-align: center;
  }

  h1 {
    font-size: clamp(32px, 6vw, 44px);
    letter-spacing: -0.02em;
  }

  p {
    color: var(--text-secondary);
    font-size: 18px;
  }
</style>
