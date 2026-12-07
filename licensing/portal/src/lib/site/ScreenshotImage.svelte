<script lang="ts">
  import type { Screenshot } from '#lib/screenshots.js';

  let {
    screenshot,
    sizes,
    eager = false
  }: {
    screenshot: Screenshot;
    /** The displayed width per viewport, so browsers pick the smallest sufficient file. */
    sizes: string;
    eager?: boolean;
  } = $props();
</script>

<picture>
  {#each Object.entries(screenshot.image.sources) as [format, srcset]}
    <source type={`image/${format}`} {srcset} {sizes} />
  {/each}
  <img
    src={screenshot.image.img.src}
    alt={screenshot.alt}
    width={screenshot.image.img.w}
    height={screenshot.image.img.h}
    loading={eager ? 'eager' : 'lazy'}
    fetchpriority={eager ? 'high' : undefined}
    decoding="async"
    data-app-screenshot
  />
</picture>

<style>
  picture {
    display: contents;
  }

  img {
    width: 100%;
    height: auto;
  }
</style>
