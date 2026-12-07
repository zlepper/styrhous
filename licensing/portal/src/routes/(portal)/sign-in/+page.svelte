<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import SignInCard from '#lib/components/SignInCard.svelte';
  import { signInDestination } from '#lib/navigation.js';
  import { getPortalSession } from '#lib/session.svelte.js';

  const session = getPortalSession();
  const destination = $derived(
    signInDestination(page.url.searchParams.get('returnUrl'), page.url.origin)
  );

  $effect(() => {
    if (!session.email) return;
    // Signed-in users only meet a sign-in error while linking a provider on the account page.
    const error = page.url.searchParams.get('authenticationError');
    const target = error ? `/account?authenticationError=${encodeURIComponent(error)}` : destination;
    void goto(target, { replaceState: true });
  });
</script>

<svelte:head><title>Sign in · Styrhous</title></svelte:head>

<!-- Wait for the first session check, so signed-in users never see the card. -->
{#if !session.email && (session.current || session.error)}
  <SignInCard returnUrl={destination} />
{/if}
