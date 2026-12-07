<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import BrandLink from '#lib/components/BrandLink.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import { portalErrorMessage } from '#lib/api.js';
  import { isCurrentPortalRoute, portalNavigation } from '#lib/navigation.js';
  import { getPortalSession } from '#lib/session.svelte.js';

  const menuId = 'account-menu';
  const session = getPortalSession();
  let menu = $state<HTMLElement>();
  let signingOut = $state(false);
  let error = $state<string | null>(null);

  async function signOut() {
    if (signingOut) return;
    signingOut = true;
    error = null;
    try {
      await session.signOut();
      await goto('/sign-in');
    } catch (reason) {
      error = portalErrorMessage(reason);
    } finally {
      signingOut = false;
    }
  }
</script>

<header>
  <div class="container bar">
    <BrandLink />
    <nav aria-label="Portal">
      {#each portalNavigation as { label, href }}
        <a {href} aria-current={isCurrentPortalRoute(page.url.pathname, href) ? 'page' : undefined}>
          {label}
        </a>
      {/each}
    </nav>
    {#if session.email}
      <button
        class="account"
        type="button"
        popovertarget={menuId}
        aria-label={`Account menu for ${session.email}`}
      >
        <span class="avatar" aria-hidden="true">{session.email.slice(0, 2).toUpperCase()}</span>
        <span class="email">{session.email}</span>
        <Icon name="chevron-down" />
      </button>
      <div class="menu" id={menuId} popover="auto" role="group" aria-label="Account" bind:this={menu}>
        <p>{session.email}</p>
        <a class="menu-item" href="/account" onclick={() => menu?.hidePopover()}>Account</a>
        <button class="menu-item" type="button" disabled={signingOut} onclick={() => void signOut()}>
          {signingOut ? 'Signing out…' : 'Sign out'}
        </button>
        {#if error}<p class="error" role="alert">{error}</p>{/if}
      </div>
    {/if}
  </div>
</header>

<style>
  header {
    border-bottom: 1px solid var(--divider-subtle);
    background: var(--nav-rail);
  }

  .bar {
    display: flex;
    align-items: center;
    gap: 0 32px;
    min-height: 64px;
  }

  nav {
    display: flex;
    flex: 1;
    gap: 4px;
  }

  nav a {
    padding: 8px 12px;
    border-radius: var(--radius-control);
    color: var(--text-secondary);
    font-size: 14px;
    font-weight: 500;
  }

  nav a:hover {
    background: var(--control-fill);
    color: var(--text-primary);
  }

  nav a[aria-current] {
    background: var(--accent-tint);
    color: var(--accent-text);
    font-weight: 600;
  }

  .account {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    min-height: 44px;
    padding: 6px 8px;
    border: 0;
    border-radius: var(--radius-pill);
    background: transparent;
    color: var(--text-muted);
    font-size: 14px;
  }

  .account:hover {
    background: var(--control-fill);
  }

  .avatar {
    display: grid;
    flex: none;
    place-items: center;
    width: 30px;
    height: 30px;
    border-radius: var(--radius-pill);
    background: var(--avatar-fill);
    color: var(--text-on-fill);
    font-size: 12px;
    font-weight: 700;
  }

  .email {
    max-width: 240px;
    overflow: hidden;
    color: var(--text-secondary);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .menu {
    /* Absolute, so the menu stays under the header when the page scrolls. */
    position: absolute;
    top: 60px;
    right: max(var(--gutter), calc((100% - var(--page-width)) / 2));
  }

  .menu p {
    max-width: 280px;
    padding: 8px 12px;
    color: var(--text-muted);
    font-size: 13px;
    overflow-wrap: anywhere;
  }

  .menu .error {
    color: var(--danger-text);
  }

  @media (max-width: 767.98px) {
    .bar {
      flex-wrap: wrap;
      justify-content: space-between;
      padding-block: 10px;
    }

    /* The tabs get their own row, aligned with the brand by their text. */
    nav {
      flex: 1 0 100%;
      order: 1;
      margin-inline: -12px;
    }

    nav a {
      padding-block: 11px;
    }

    .email {
      display: none;
    }
  }
</style>
