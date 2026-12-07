<script lang="ts" module>
  const copy = {
    default: { title: 'Sign in to Styrhous', message: "Manage your company's seats and billing." },
    device: {
      title: 'Sign in to approve your computer',
      message: 'Your computer is waiting for approval.'
    },
    invitation: {
      title: 'Sign in to accept your invitation',
      message: 'Use the account with the invited email address.'
    },
    expired: { title: 'Your session has ended', message: 'Sign in again to continue.' }
  } as const;

  /** Why the user is asked to sign in. */
  export type SignInContext = keyof typeof copy;
</script>

<script lang="ts">
  import { page } from '$app/state';
  import { onMount } from 'svelte';
  import {
    authenticationFailureMessage,
    authenticationProviderLabel,
    createPortalApi,
    portalErrorMessage,
    type AuthenticationProvider
  } from '#lib/api.js';
  import { getPortalSession } from '#lib/session.svelte.js';
  import BrandMark from './BrandMark.svelte';
  import ProviderIcon from './ProviderIcon.svelte';

  let {
    context = 'default',
    returnUrl,
    onretry
  }: {
    context?: SignInContext;
    /** Where to go after signing in; the current page by default. */
    returnUrl?: string;
    /** Called when the user turns out to have signed in elsewhere, such as in another tab. */
    onretry?: () => void;
  } = $props();

  const api = createPortalApi();
  const session = getPortalSession();
  let providers = $state<readonly AuthenticationProvider[]>([]);
  let loading = $state(true);
  let error = $state<string | null>(null);
  const authenticationFailure = $derived(
    authenticationFailureMessage(page.url.searchParams.get('authenticationError'))
  );
  const destination = $derived.by(() => {
    if (returnUrl) return returnUrl;
    const search = new URLSearchParams(page.url.search);
    search.delete('authenticationError');
    const query = search.toString();
    return `${page.url.pathname}${query ? `?${query}` : ''}`;
  });

  onMount(() => {
    void loadProviders();
    session.signInShown = true;
    let mounted = true;
    const refreshSession = async () => {
      await session.load();
      if (mounted && session.email) onretry?.();
    };
    window.addEventListener('focus', refreshSession);
    return () => {
      mounted = false;
      session.signInShown = false;
      window.removeEventListener('focus', refreshSession);
    };
  });

  async function loadProviders() {
    loading = true;
    error = null;
    try {
      providers = await api.listAuthenticationProviders();
    } catch (reason) {
      error = portalErrorMessage(reason);
    } finally {
      loading = false;
    }
  }
</script>

<div class="sign-in">
  <section class="panel" aria-labelledby="sign-in-heading">
    <BrandMark size={48} detailed />
    <h1 id="sign-in-heading">{copy[context].title}</h1>
    <p class="message-copy">{copy[context].message}</p>
    {#if authenticationFailure}
      <p class="message error" role="alert">{authenticationFailure}</p>
    {/if}

    <div class="providers">
      {#if loading}
        <p class="muted" role="status">Loading sign-in options…</p>
      {:else if error}
        <p class="message error" role="alert">{error}</p>
        <button class="button large" type="button" onclick={() => void loadProviders()}>
          Retry sign-in options
        </button>
      {:else if providers.length === 0}
        <p role="alert">Sign-in is unavailable. Try again later.</p>
      {:else}
        {#each providers as provider, index}
          <a
            class="button large"
            class:inverse={index === 0}
            href={`/auth/sign-in/${provider}?returnUrl=${encodeURIComponent(destination)}`}
            data-sveltekit-reload
          >
            <ProviderIcon {provider} />Continue with {authenticationProviderLabel(provider)}
          </a>
        {/each}
      {/if}
    </div>

    <p class="terms">
      By continuing you agree to the <a href="/terms">Terms of service</a> and
      <a href="/privacy">Privacy policy</a>.
    </p>
  </section>
  <p class="free">
    Personal use or a small company? No account needed. <a href="/#download">Just download</a>.
  </p>
</div>

<style>
  .sign-in {
    width: 100%;
    max-width: 400px;
    margin: auto;
    text-align: center;
  }

  section {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: clamp(32px, 8vw, 48px) clamp(20px, 7vw, 40px) clamp(28px, 7vw, 40px);
    box-shadow: var(--shadow-raised);
  }

  h1 {
    margin-top: 24px;
    font-size: 24px;
    letter-spacing: -0.02em;
  }

  .message-copy {
    margin-top: 10px;
    color: var(--text-secondary);
    font-size: 15px;
    line-height: 1.6;
  }

  .message {
    width: 100%;
    text-align: left;
  }

  .message-copy + .message {
    margin-top: 24px;
  }

  .providers {
    display: flex;
    flex-direction: column;
    gap: 12px;
    width: 100%;
    margin-top: 32px;
  }

  .providers .button {
    gap: 12px;
    min-height: 48px;
    padding-block: 12px;
  }

  .terms {
    margin-top: 28px;
    color: var(--text-muted);
    font-size: 13px;
    line-height: 1.6;
  }

  .free a,
  .terms a {
    white-space: nowrap;
  }

  .free {
    margin-top: 24px;
    color: var(--text-muted);
    font-size: 14px;
    line-height: 1.6;
  }
</style>
