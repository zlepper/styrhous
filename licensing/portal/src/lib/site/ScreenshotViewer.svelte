<script lang="ts">
  import { tick } from 'svelte';
  import Icon from '#lib/components/Icon.svelte';
  import type { Feature } from '#lib/screenshots.js';
  import ScreenshotImage from './ScreenshotImage.svelte';

  let { screenshots }: { screenshots: readonly Feature[] } = $props();

  let dialog: HTMLDialogElement | undefined;
  let frame = $state<HTMLElement>();
  let index = $state<number | null>(null);
  const current = $derived(index === null ? null : screenshots[index]);

  export async function open(start: number) {
    index = start;
    await tick();
    // The browser moves focus into the dialog, and back to the opening link when it closes.
    dialog?.showModal();
  }

  function step(offset: number) {
    if (index === null) return;
    index = (index + offset + screenshots.length) % screenshots.length;
    frame?.scrollTo(0, 0);
  }

  function onkeydown(event: KeyboardEvent) {
    // Arrow keys scroll an image that is larger than its frame.
    if (event.target === frame && frame.scrollWidth > frame.clientWidth) return;
    if (event.key === 'ArrowLeft') step(-1);
    else if (event.key === 'ArrowRight') step(1);
    else return;
    event.preventDefault();
  }

  function closeFromBackdrop(event: MouseEvent) {
    if (event.target === dialog) dialog?.close();
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions (Escape and Close cover the keyboard) -->
<dialog
  bind:this={dialog}
  aria-label={current?.title}
  onclose={() => (index = null)}
  onclick={closeFromBackdrop}
  {onkeydown}
>
  {#if current && index !== null}
    <figure>
      <!-- svelte-ignore a11y_no_noninteractive_tabindex (keyboard users scroll the image here) -->
      <div class="frame" bind:this={frame} role="group" aria-label="Screenshot" tabindex="0">
        {#key current}
          <ScreenshotImage
            screenshot={current}
            sizes="(min-width: 1584px) 1536px, (min-width: 900px) 100vw, 900px"
            eager
          />
        {/key}
      </div>
      <figcaption>
        <span class="title" aria-live="polite">
          <strong>{current.title}</strong>
          <span class="caption">{index + 1} of {screenshots.length}</span>
        </span>
        <span class="controls">
          <button class="button step" type="button" aria-label="Previous screenshot" onclick={() => step(-1)}>
            <Icon name="chevron-left" />
          </button>
          <button class="button step" type="button" aria-label="Next screenshot" onclick={() => step(1)}>
            <Icon name="chevron-right" />
          </button>
          <!-- svelte-ignore a11y_autofocus (a modal dialog must move focus inside) -->
          <button class="button" type="button" autofocus onclick={() => dialog?.close()}>
            <Icon name="close" />Close
          </button>
        </span>
      </figcaption>
    </figure>
  {/if}
</dialog>

<style>
  dialog {
    width: 100%;
    max-width: calc(1536px + 48px);
    max-height: none;
    margin: auto;
    padding: 24px;
    border: 0;
    background: transparent;
    color: var(--text-primary);
  }

  dialog::backdrop {
    background: var(--scrim);
    backdrop-filter: blur(6px);
  }

  figure {
    display: flex;
    flex-direction: column;
    gap: 16px;
    /* As wide as the 3:2 image can be while the whole viewer fits the window. */
    width: min(100%, calc((100dvh - 120px) * 1.5));
    margin-inline: auto;
  }

  .frame {
    overflow: auto;
    border-radius: var(--radius-panel);
    box-shadow: var(--shadow-overlay);
  }

  figcaption {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px 24px;
  }

  .title {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 4px 12px;
  }

  .title strong {
    font-family: var(--font-display);
    font-size: 18px;
  }

  .controls {
    display: flex;
    gap: 8px;
  }

  .step {
    width: 40px;
    padding: 0;
  }

  @media (pointer: coarse) {
    .step {
      width: 44px;
    }
  }

  /* Shrunk to a phone, the screenshots are unreadable, so the image keeps its size and scrolls. */
  @media (max-width: 719.98px), (max-height: 499.98px) {
    dialog {
      padding: 16px;
    }

    figure {
      --controls-height: 180px;

      width: 100%;
    }

    .frame {
      max-height: calc(100dvh - var(--controls-height));
      overscroll-behavior: contain;
    }

    .frame :global(img) {
      width: 900px;
    }
  }

  @media (max-height: 499.98px) {
    dialog {
      padding-block: 12px;
    }

    figure {
      --controls-height: 80px;

      gap: 12px;
    }
  }
</style>
