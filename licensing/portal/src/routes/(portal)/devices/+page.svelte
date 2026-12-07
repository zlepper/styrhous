<script lang="ts">
  import { onMount, tick } from 'svelte';
  import DeviceRow from '#lib/components/DeviceRow.svelte';
  import PageHeading from '#lib/components/PageHeading.svelte';
  import SignInCard, { type SignInContext } from '#lib/components/SignInCard.svelte';
  import StatePanel from '#lib/components/StatePanel.svelte';
  import StatusPill from '#lib/components/StatusPill.svelte';
  import {
    createPortalApi,
    PortalAuthenticationRequiredError,
    portalErrorMessage,
    type ActiveDevice,
    type DeviceList,
    type OrganizationSummary,
    type SeatEntitlement
  } from '#lib/api.js';
  import { formatUtcDate } from '#lib/date.js';
  import { entitlementLabel, entitlementTone } from '#lib/entitlements.js';

  type SeatWorkspace = Readonly<{
    entitlement: SeatEntitlement;
    organization: OrganizationSummary | null;
    devices: DeviceList;
  }>;

  const api = createPortalApi();

  let seats = $state<readonly SeatWorkspace[]>([]);
  // Everyone has a personal seat, but it only matters with a plan or devices on it.
  const listedSeats = $derived(
    seats.filter(
      ({ organization, entitlement, devices }) =>
        organization || entitlement.isEligible || devices.activeDevices.length > 0
    )
  );
  let loading = $state(true);
  let signIn = $state<SignInContext | null>(null);
  let pageError = $state<string | null>(null);
  let actionError = $state<string | null>(null);
  let actionStatus = $state<string | null>(null);
  let busyActivationId = $state<string | null>(null);
  let actionStatusElement = $state<HTMLParagraphElement | null>(null);
  let seatLoad = 0;

  onMount(() => {
    void loadSeats();
  });

  async function loadSeats() {
    const load = ++seatLoad;
    loading = true;
    signIn = null;
    pageError = null;
    try {
      const [organizations, entitlements] = await Promise.all([
        api.listOrganizations(),
        api.listEntitlements()
      ]);
      const organizationsBySeat = new Map(
        organizations.map((organization) => [organization.seatId, organization])
      );
      const loadedSeats = await Promise.all(
        entitlements.map(async (entitlement) => ({
          entitlement,
          organization: organizationsBySeat.get(entitlement.seatId) ?? null,
          devices: await api.listDevices(entitlement.seatId)
        }))
      );
      if (load !== seatLoad) return;

      seats = loadedSeats;
    } catch (error) {
      if (load !== seatLoad) return;
      if (error instanceof PortalAuthenticationRequiredError) signIn = 'default';
      pageError = portalErrorMessage(error);
      seats = [];
    } finally {
      if (load === seatLoad) loading = false;
    }
  }

  async function revokeDevice(seat: SeatWorkspace, device: ActiveDevice) {
    if (!window.confirm(`Remove ${device.displayName}? It will need to be activated again for licensed access.`)) return;

    busyActivationId = device.activationId;
    actionError = null;
    actionStatus = null;
    try {
      await api.revokeDevice(device.activationId);
      seats = seats.map((candidate) =>
        candidate.entitlement.seatId === seat.entitlement.seatId
          ? {
              ...candidate,
              devices: {
                ...candidate.devices,
                activeDevices: candidate.devices.activeDevices.filter(
                  (activeDevice) => activeDevice.activationId !== device.activationId
                )
              }
            }
          : candidate
      );
      actionStatus = `${device.displayName} was removed.`;
      await tick();
      actionStatusElement?.focus();
    } catch (error) {
      if (error instanceof PortalAuthenticationRequiredError) signIn = 'expired';
      else actionError = portalErrorMessage(error);
    } finally {
      busyActivationId = null;
    }
  }

  function seatName(seat: SeatWorkspace) {
    return seat.organization?.name ?? 'Personal seat';
  }

  function isProductSeatDisabled(seat: SeatWorkspace) {
    return seat.entitlement.reasonCode === 'product_seat_not_assigned';
  }

</script>

<svelte:head>
  <title>Devices · Styrhous</title>
</svelte:head>

{#if signIn}
  <SignInCard context={signIn} onretry={() => void loadSeats()} />
{:else}
  <PageHeading title="Devices" description="Computers signed in with your seats." />

  <div class="messages" aria-live="polite">
    {#if actionStatus}
      <p bind:this={actionStatusElement} class="message success" role="status" tabindex="-1">
        {actionStatus}
      </p>
    {/if}
    {#if actionError}<p class="message error" role="alert">{actionError}</p>{/if}
  </div>

  {#if loading}
    <StatePanel busy heading="Loading devices" message="Loading seats and active devices." />
  {:else if pageError}
    <StatePanel tone="error" heading="Devices could not be loaded" message={pageError}>
      <button class="button" type="button" onclick={() => void loadSeats()}>Try again</button>
    </StatePanel>
  {:else if listedSeats.length === 0}
    <StatePanel
      heading="No devices"
      message="Devices appear here once an organization gives you a seat. Free use needs no seat or sign-in."
    />
  {:else}
    {#each listedSeats as seat (seat.entitlement.seatId)}
      {@const { entitlement, devices } = seat}
      <section class="panel" aria-labelledby={`seat-${entitlement.seatId}`}>
        <div class="panel-section panel-heading">
          <div>
            <h2 id={`seat-${entitlement.seatId}`}>{seatName(seat)}</h2>
            <p class="muted">
              {#if isProductSeatDisabled(seat)}
                Devices regain licensed access once you have a seat.
              {:else}
                {devices.activeDevices.length} of {devices.deviceLimit} devices in use
                {#if entitlement.validUntil}
                  · {entitlement.isEligible ? 'Valid until' : 'Was valid until'}
                  <time datetime={entitlement.validUntil}>{formatUtcDate(entitlement.validUntil)}</time>
                {/if}
              {/if}
            </p>
          </div>
          <StatusPill tone={entitlementTone(entitlement)}>
            {entitlementLabel(entitlement.reasonCode)}
          </StatusPill>
        </div>
        <div class="panel-section">
          {#if devices.activeDevices.length === 0}
            <p class="muted">No devices yet. Sign in to Styrhous on your computer to add one.</p>
          {:else}
            <ul>
              {#each devices.activeDevices as device (device.activationId)}
                <DeviceRow
                  {device}
                  disabled={busyActivationId !== null}
                  busy={busyActivationId === device.activationId}
                  onrevoke={() => void revokeDevice(seat, device)}
                />
              {/each}
            </ul>
          {/if}
        </div>
      </section>
    {/each}
  {/if}
{/if}

<style>
  .panel-heading .muted {
    margin-top: 6px;
  }
</style>
