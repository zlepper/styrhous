<script lang="ts">
  import Icon from '#lib/components/Icon.svelte';
  import type { Feature } from '#lib/screenshots.js';
  import ScreenshotImage from './ScreenshotImage.svelte';

  let { feature, onenlarge }: { feature: Feature; onenlarge: () => void } = $props();

  function enlarge(event: MouseEvent) {
    // Modified clicks open the image itself, as on any link.
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    onenlarge();
  }
</script>

<article>
  <!-- A link, so the full image also opens without JavaScript. -->
  <a
    href={feature.image.img.src}
    aria-label={`Enlarge screenshot: ${feature.title}`}
    data-sveltekit-reload
    onclick={enlarge}
  >
    <ScreenshotImage
      screenshot={feature}
      sizes="(min-width: 1200px) 384px, (min-width: 1072px) 33vw, (min-width: 720px) 50vw, 100vw"
    />
    <span class="enlarge" aria-hidden="true"><Icon name="enlarge" size={14} />Enlarge</span>
  </a>
  <div>
    <h3>{feature.title}</h3>
    <p>{feature.description}</p>
  </div>
</article>

<style>
  article {
    display: flex;
    flex-direction: column;
    gap: 20px;
    min-width: 0;
  }

  a {
    position: relative;
    display: block;
    overflow: hidden;
    border-radius: var(--radius-panel);
    background: var(--surface-sunken);
    box-shadow: var(--shadow-raised);
    cursor: zoom-in;
  }

  a :global(img) {
    aspect-ratio: 16 / 10;
    object-fit: cover;
    object-position: top left;
    transition: transform 0.2s ease;
  }

  a:hover :global(img) {
    transform: scale(1.015);
  }

  .enlarge {
    position: absolute;
    right: 12px;
    bottom: 12px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 28px;
    padding: 0 12px;
    border-radius: var(--radius-pill);
    background: var(--surface-raised);
    box-shadow: var(--shadow-tooltip);
    color: var(--text-primary);
    font-size: 12px;
    font-weight: 600;
  }

  a:hover .enlarge {
    background: var(--accent-fill);
    color: var(--text-on-fill);
  }

  h3 {
    font-size: 18px;
  }

  p {
    margin-top: 8px;
    color: var(--text-secondary);
    line-height: 1.6;
  }
</style>
