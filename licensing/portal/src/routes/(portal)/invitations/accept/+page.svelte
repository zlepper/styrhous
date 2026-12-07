<script lang="ts">
  import { replaceState } from '$app/navigation';
  import { page } from '$app/state';
  import { onMount } from 'svelte';
  import {
    createPortalApi,
    PortalAuthenticationRequiredError,
    portalErrorMessage,
    type OrganizationInvitationAcceptance
  } from '#lib/api.js';
  import PageHeading from '#lib/components/PageHeading.svelte';
  import SignInCard from '#lib/components/SignInCard.svelte';
  import StatePanel from '#lib/components/StatePanel.svelte';

  const api = createPortalApi();
  let loading = $state(true);
  let authenticationRequired = $state(false);
  let acceptance = $state<OrganizationInvitationAcceptance | null>(null);
  let error = $state<string | null>(null);

  onMount(() => void acceptInvitation());

  async function acceptInvitation() {
    const secret = page.url.searchParams.get('secret')?.trim();
    if (!secret) {
      error = 'This invitation link is missing its acceptance secret.';
      loading = false;
      return;
    }

    loading = true;
    authenticationRequired = false;
    acceptance = null;
    error = null;
    try {
      acceptance = await api.acceptInvitation(secret);
      removeSecretFromAddress();
    } catch (reason) {
      authenticationRequired = reason instanceof PortalAuthenticationRequiredError;
      error = portalErrorMessage(reason);
      if (!authenticationRequired) removeSecretFromAddress();
    } finally {
      loading = false;
    }
  }

  function removeSecretFromAddress() {
    const url = new URL(page.url.href);
    url.searchParams.delete('secret');
    replaceState(`${url.pathname}${url.search}${url.hash}`, page.state);
  }

</script>

<svelte:head>
  <title>Accept invitation · Styrhous</title>
</svelte:head>

{#if authenticationRequired}
  <SignInCard context="invitation" onretry={() => void acceptInvitation()} />
{:else}
  <PageHeading title="Organization invitation" />
  {#if loading}
    <StatePanel busy heading="Accepting invitation" message="Confirming your membership and seat." />
  {:else if acceptance}
    <div role="status">
      <StatePanel
        heading="You joined the organization"
        message={`You are ${acceptance.role === 'admin' ? 'an admin' : 'a member'}. ${
          acceptance.productSeatAssigned ? 'A seat was assigned to you.' : 'No seat was assigned.'
        }`}
      >
        <a class="button primary" href="/organizations">Open organizations</a>
      </StatePanel>
    </div>
  {:else}
    <StatePanel
      tone="error"
      heading="This invitation could not be accepted"
      message={error ?? 'The invitation is no longer available.'}
    >
      <a class="button" href="/organizations">Open organizations</a>
    </StatePanel>
  {/if}
{/if}
