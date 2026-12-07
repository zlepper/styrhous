<script lang="ts">
  import BrandMark from './BrandMark.svelte';
</script>

<a href="/" aria-label="Styrhous home">
  <BrandMark />
  <span>Styrhous</span>
</a>

<style>
  a {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 44px;
    border-radius: 8px;
    color: var(--text-primary);
    font-size: 17px;
    font-weight: 600;
    letter-spacing: -0.01em;
  }
</style>
