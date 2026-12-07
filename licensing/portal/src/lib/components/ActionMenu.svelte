<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';

  let {
    subject,
    disabled = false,
    children
  }: {
    subject: string;
    disabled?: boolean;
    /** Buttons with the `menu-item` class; choosing one closes the menu. */
    children: Snippet;
  } = $props();

  const id = $props.id();
  let menu: HTMLElement;

  function focusFirstAction(event: ToggleEvent) {
    if (event.newState !== 'open') return;
    requestAnimationFrame(() =>
      menu.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus()
    );
  }

  /** Runs before the action, which may open a confirmation. */
  function closeOnAction(event: MouseEvent) {
    if ((event.target as Element).closest('button')) menu.hidePopover();
  }
</script>

<div class="actions">
  <button
    class="icon-button"
    type="button"
    {disabled}
    popovertarget={id}
    aria-label={`Actions for ${subject}`}
  >
    <Icon name="more" size={20} stroke={3.5} />
  </button>
  <!-- svelte-ignore a11y_click_events_have_key_events (the buttons inside handle the keyboard) -->
  <div
    class="menu"
    {id}
    popover="auto"
    role="group"
    aria-label="Actions"
    bind:this={menu}
    ontoggle={focusFirstAction}
    onclickcapture={closeOnAction}
  >
    {@render children()}
  </div>
</div>

<style>
  .actions {
    display: flex;
    justify-content: flex-end;
  }

  .menu {
    position: fixed;
    position-area: bottom span-left;
    position-try-fallbacks: flip-block;
    margin-block: 4px;
  }
</style>
