<script lang="ts">
  import { page } from '$app/state';
  import BrandLink from '#lib/components/BrandLink.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import { siteNavigation } from '#lib/links.js';

  const menuId = 'site-menu';
  let menu: HTMLElement | undefined;

  const currentPage = (href: string) => (page.url.pathname === href ? 'page' : undefined);
</script>

<header>
  <div class="container bar">
    <BrandLink />
    <nav class="links" aria-label="Main">
      {#each siteNavigation as { label, href }}
        <a {href} aria-current={currentPage(href)}>{label}</a>
      {/each}
    </nav>
    <div class="actions">
      <a class="sign-in" href="/sign-in">Sign in</a>
      <a class="button primary" href="/#download">Download</a>
      <button class="icon-button menu-button" type="button" popovertarget={menuId} aria-label="Menu">
        <Icon name="menu" size={22} />
      </button>
    </div>
  </div>
  <!-- A popover closes on Escape and outside clicks, and opens without JavaScript. -->
  <nav class="menu" id={menuId} popover="auto" aria-label="Menu" bind:this={menu}>
    {#each [...siteNavigation, { label: 'Sign in', href: '/sign-in' }] as { label, href }}
      <a class="menu-item" {href} aria-current={currentPage(href)} onclick={() => menu?.hidePopover()}>
        {label}
      </a>
    {/each}
  </nav>
</header>

<style>
  header {
    border-bottom: 1px solid var(--divider);
  }

  .bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px 24px;
    min-height: 72px;
  }

  .links {
    display: flex;
    gap: 8px;
  }

  .links a,
  .sign-in {
    padding: 10px 14px;
    border-radius: var(--radius-pill);
    color: var(--text-secondary);
    font-size: 15px;
    font-weight: 500;
  }

  .links a:is(:hover, [aria-current]) {
    color: var(--text-primary);
  }

  .sign-in:hover {
    background: var(--button-fill-hover);
    color: var(--text-primary);
  }

  .actions {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .actions .button {
    font-size: 15px;
  }

  .menu-button {
    width: 44px;
    height: 44px;
    margin-right: -8px;
    color: var(--text-primary);
  }

  .menu {
    /* Absolute, so the menu stays under the header when the page scrolls. */
    position: absolute;
    top: 68px;
    right: var(--gutter);
    min-width: 220px;
  }

  .menu .menu-item {
    min-height: 48px;
    font-size: 16px;
  }

  @media (min-width: 720px) {
    .menu-button,
    .menu {
      display: none;
    }
  }

  @media (max-width: 719.98px) {
    .links,
    .sign-in {
      display: none;
    }
  }
</style>
