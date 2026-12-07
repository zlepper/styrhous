<script lang="ts">
  import { page } from '$app/state';
  import PageHeading from '#lib/components/PageHeading.svelte';
  import SignInCard, { type SignInContext } from '#lib/components/SignInCard.svelte';
  import StatePanel from '#lib/components/StatePanel.svelte';
  import {
    authenticationFailureMessage,
    authenticationProviderLabel,
    createPortalApi,
    PortalAuthenticationRequiredError,
    portalErrorMessage,
    type AuthenticationProvider
  } from '#lib/api.js';
  import { getPortalSession } from '#lib/session.svelte.js';

  const api = createPortalApi();
  const session = getPortalSession();
  let signInContext = $state<SignInContext>('default');
  let error = $state<string | null>(null);
  let status = $state<string | null>(null);
  let pendingAction = $state<string | null>(null);
  const account = $derived(session.current?.authenticated ? session.current : null);
  const linkedProviders = $derived(account?.linkedProviders ?? []);
  const unlinkedProviders = $derived(
    account?.configuredProviders.filter((provider) => !linkedProviders.includes(provider)) ?? []
  );
  const authenticationFailure = $derived(
    authenticationFailureMessage(page.url.searchParams.get('authenticationError'))
  );

  function unlink(provider: AuthenticationProvider) {
    const label = authenticationProviderLabel(provider);
    if (pendingAction || !window.confirm(`Remove ${label} from this Styrhous account?`)) return;
    return runAction(`unlink:${provider}`, async () => {
      await api.unlinkAuthenticationProvider(provider);
      status = `${label} was unlinked.`;
      await session.load();
      error = session.error;
    });
  }

  function signOut() {
    return runAction('sign-out', () => session.signOut());
  }

  async function runAction(name: string, action: () => Promise<void>) {
    if (pendingAction) return;
    pendingAction = name;
    error = null;
    status = null;
    try {
      await action();
    } catch (reason) {
      if (reason instanceof PortalAuthenticationRequiredError) {
        signInContext = 'expired';
        session.end();
      } else {
        error = portalErrorMessage(reason);
      }
    } finally {
      pendingAction = null;
    }
  }
</script>

<svelte:head><title>Account · Styrhous</title></svelte:head>

{#if session.current && !account}
  <SignInCard context={signInContext} />
{:else}
  <PageHeading title="Account" />
  {#if account}
    <div class="messages" aria-live="polite">
      {#if authenticationFailure}
        <p class="message error" role="alert">{authenticationFailure}</p>
      {/if}
      {#if status}<p class="message success" role="status">{status}</p>{/if}
      {#if error}<p class="message error" role="alert">{error}</p>{/if}
    </div>

    <section class="panel" aria-labelledby="identity-heading" aria-busy={pendingAction !== null}>
      <div class="panel-section panel-heading">
        <h2 id="identity-heading">{account.email}</h2>
        <button
          class="button"
          type="button"
          disabled={pendingAction !== null}
          onclick={() => void signOut()}>Sign out</button
        >
      </div>

      <div class="panel-section">
        <h3 class="caption">Sign-in methods</h3>
        <ul>
          {#each linkedProviders as provider}
            {@const label = authenticationProviderLabel(provider)}
            <li>
              <strong>{label}</strong>
              {#if linkedProviders.length === 1}
                <span class="muted">Your only sign-in method</span>
              {:else if account.recentlyAuthenticated}
                <button
                  class="button small danger"
                  type="button"
                  aria-label={`Remove ${label}`}
                  disabled={pendingAction !== null}
                  onclick={() => void unlink(provider)}>Remove</button
                >
              {:else}
                <a
                  class="button small"
                  href={`/auth/reauth/${provider}?returnUrl=/account`}
                  data-sveltekit-reload>Sign in again to remove</a
                >
              {/if}
            </li>
          {/each}
        </ul>
      </div>

      <div class="panel-section">
        <h3 class="caption">Add a sign-in method</h3>
        <div class="button-row">
          {#each unlinkedProviders as provider}
            {@const label = authenticationProviderLabel(provider)}
            {#if account.recentlyAuthenticated}
              <a class="button" href={`/auth/link/${provider}?returnUrl=/account`} data-sveltekit-reload>
                Add {label}
              </a>
            {:else}
              <a
                class="button"
                href={`/auth/reauth/${linkedProviders[0]}?returnUrl=/account`}
                data-sveltekit-reload
              >
                Sign in again to add {label}
              </a>
            {/if}
          {:else}
            <p class="muted">All available sign-in methods are connected.</p>
          {/each}
        </div>
      </div>
    </section>
  {:else if session.loading}
    <StatePanel busy heading="Loading account" />
  {:else}
    <StatePanel tone="error" heading="Account could not be loaded" message={session.error ?? undefined}>
      <button class="button" type="button" onclick={() => void session.load()}>Try again</button>
    </StatePanel>
  {/if}
{/if}

<style>
  .panel-heading {
    align-items: center;
  }

  ul {
    margin-block: 4px -12px;
  }

  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 12px;
    min-height: 60px;
    padding-block: 10px;
  }

  li + li {
    border-top: 1px solid var(--divider-subtle);
  }

  strong {
    font-size: 15px;
    font-weight: 500;
  }

  .button-row {
    margin-top: 16px;
  }
</style>
