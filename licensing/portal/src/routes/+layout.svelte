<script lang="ts">
  import favicon from '#lib/assets/favicon.svg?url&no-inline';
  import '../styles/fonts.css';
  import '../styles/tokens.css';
  import '../styles/base.css';

  let { children } = $props();
</script>

<svelte:head>
  <link rel="icon" href={favicon} type="image/svg+xml" />
</svelte:head>

<a class="skip-link" href="#main-content">Skip to main content</a>
{@render children()}
