<script lang="ts">
  import { page } from '$app/state';
  import { tick } from 'svelte';
  import DeviceRow from '#lib/components/DeviceRow.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import SignInCard from '#lib/components/SignInCard.svelte';
  import {
    createPortalApi,
    PortalAuthenticationRequiredError,
    portalErrorMessage,
    type ActiveDevice,
    type DeviceAuthorizationApproval,
    type DeviceAuthorizationSeat
  } from '#lib/api.js';
  import { formatMinutesAgo, formatUtcDate } from '#lib/date.js';
  import { entitlementLabel } from '#lib/entitlements.js';

  const api = createPortalApi();
  const userCode = $derived(page.url.searchParams.get('user_code')?.trim() ?? '');

  let approval = $state<DeviceAuthorizationApproval | null>(null);
  let selectedSeatId = $state('');
  let loading = $state(true);
  let submitting = $state(false);
  let busyActivationId = $state<string | null>(null);
  let authenticationRequired = $state(false);
  let pageError = $state<string | null>(null);
  let actionError = $state<string | null>(null);
  let completedMessage = $state<string | null>(null);
  let statusElement = $state<HTMLParagraphElement | null>(null);
  let approvalLoadId = 0;
  let authorizationGeneration = 0;

  const selectedSeat = $derived(
    approval?.eligibleSeats.find((seat) => seat.seatId === selectedSeatId) ?? null
  );

  $effect(() => {
    const requestedCode = userCode;
    const controller = new AbortController();
    authorizationGeneration += 1;
    submitting = false;
    busyActivationId = null;
    completedMessage = null;
    void loadApproval(true, requestedCode, controller.signal);
    return () => controller.abort();
  });

  async function loadApproval(
    clearActionError = true,
    requestedCode = userCode,
    signal?: AbortSignal
  ) {
    const loadId = ++approvalLoadId;
    loading = true;
    pageError = null;
    authenticationRequired = false;
    approval = null;
    if (clearActionError) actionError = null;
    if (!requestedCode) {
      loading = false;
      pageError = 'The desktop authorization link does not contain a user code.';
      return;
    }

    try {
      const loaded = await api.getDeviceAuthorizationApproval(requestedCode, signal);
      if (loadId !== approvalLoadId) return;
      approval = loaded;
      const existingSelection = loaded.eligibleSeats.some(
        (seat) => seat.seatId === selectedSeatId
      )
        ? selectedSeatId
        : null;
      selectedSeatId =
        loaded.selectedSeatId
        ?? existingSelection
        ?? (loaded.eligibleSeats.length === 1 ? loaded.eligibleSeats[0].seatId : '');
    } catch (error) {
      if (signal?.aborted || loadId !== approvalLoadId) return;
      authenticationRequired = error instanceof PortalAuthenticationRequiredError;
      pageError = portalErrorMessage(error);
      approval = null;
    } finally {
      if (loadId === approvalLoadId) loading = false;
    }
  }

  async function approve() {
    if (!selectedSeat?.canActivate || submitting || completedMessage) return;

    const actionGeneration = authorizationGeneration;
    const requestedCode = userCode;
    submitting = true;
    actionError = null;
    try {
      await api.approveDeviceAuthorization(requestedCode, selectedSeatId);
      if (!isCurrentAuthorization(actionGeneration, requestedCode)) return;
      completedMessage = `${approval?.installation.displayName ?? 'The desktop'} is approved. You can return to Styrhous.`;
      await focusStatus();
    } catch (error) {
      if (!isCurrentAuthorization(actionGeneration, requestedCode)) return;
      actionError = portalErrorMessage(error);
      await loadApproval(false, requestedCode);
      if (!isCurrentAuthorization(actionGeneration, requestedCode)) return;
      await focusStatus();
    } finally {
      if (isCurrentAuthorization(actionGeneration, requestedCode)) submitting = false;
    }
  }

  async function deny() {
    if (submitting || completedMessage) return;

    const actionGeneration = authorizationGeneration;
    const requestedCode = userCode;
    submitting = true;
    actionError = null;
    try {
      await api.denyDeviceAuthorization(requestedCode);
      if (!isCurrentAuthorization(actionGeneration, requestedCode)) return;
      completedMessage = 'The desktop authorization was denied. You can close this page.';
      await focusStatus();
    } catch (error) {
      if (!isCurrentAuthorization(actionGeneration, requestedCode)) return;
      actionError = portalErrorMessage(error);
      await focusStatus();
    } finally {
      if (isCurrentAuthorization(actionGeneration, requestedCode)) submitting = false;
    }
  }

  async function revoke(device: ActiveDevice) {
    if (busyActivationId || submitting) return;
    if (!window.confirm(`Remove ${device.displayName}? It will need to be activated again for licensed access.`)) return;

    const actionGeneration = authorizationGeneration;
    const requestedCode = userCode;
    busyActivationId = device.activationId;
    actionError = null;
    try {
      await api.revokeDevice(device.activationId);
      if (!isCurrentAuthorization(actionGeneration, requestedCode)) return;
      await loadApproval(false, requestedCode);
    } catch (error) {
      if (!isCurrentAuthorization(actionGeneration, requestedCode)) return;
      actionError = portalErrorMessage(error);
      await focusStatus();
    } finally {
      if (isCurrentAuthorization(actionGeneration, requestedCode)) busyActivationId = null;
    }
  }

  function isCurrentAuthorization(generation: number, requestedCode: string) {
    return generation === authorizationGeneration && requestedCode === userCode;
  }

  async function focusStatus() {
    await tick();
    statusElement?.focus();
  }

  function seatDescription(seat: DeviceAuthorizationSeat) {
    const trialEnd =
      seat.entitlementReasonCode === 'active_trial' && seat.validUntil
        ? ` · ends ${formatUtcDate(seat.validUntil)}`
        : '';
    return `${entitlementLabel(seat.entitlementReasonCode)}${trialEnd} · ${seat.activeDevices.length} of ${seat.deviceLimit} devices in use`;
  }
</script>

<svelte:head>
  <title>Approve computer · Styrhous</title>
</svelte:head>

{#if authenticationRequired}
  <SignInCard context="device" onretry={() => void loadApproval()} />
{:else}
  <section class="panel approval" aria-labelledby="approve-heading" aria-busy={loading}>
    <div class="introduction">
      <Icon name="computer" size={40} stroke={1.5} />
      {#if loading}
        <h1 id="approve-heading">Checking the request</h1>
        <p>Loading device details and available seats.</p>
      {:else if pageError || !approval}
        <h1 id="approve-heading">This request cannot be approved</h1>
        <p role="alert">{pageError ?? 'The authorization request is unavailable.'}</p>
      {:else if completedMessage}
        <h1 id="approve-heading">{approval.installation.displayName}</h1>
      {:else if approval.eligibleSeats.length === 0}
        <h1 id="approve-heading">No seat available</h1>
        <p>
          Free use doesn't need a sign-in, so you can close this page. If your organization has a
          subscription, ask it to assign you a seat.
        </p>
      {:else}
        <h1 id="approve-heading">Approve this computer?</h1>
        <p>
          Only approve a sign-in you started. Check the code matches the app{approval.eligibleSeats
            .length > 1
            ? ', then pick a seat'
            : ''}.
        </p>
      {/if}
    </div>

    <div class="messages" aria-live="polite">
      {#if completedMessage}
        <p bind:this={statusElement} class="message success" role="status" tabindex="-1">
          {completedMessage}
        </p>
      {:else if actionError}
        <p bind:this={statusElement} class="message error" role="alert" tabindex="-1">{actionError}</p>
      {/if}
    </div>

    {#if !loading && approval}
      {#if completedMessage}
        <div class="decision"><a class="button" href="/devices">View devices</a></div>
      {:else if approval.eligibleSeats.length > 0}
        {@render request(approval)}
        {@render seatChoice(approval.eligibleSeats)}
        {#if selectedSeat && !selectedSeat.canActivate}{@render fullSeat(selectedSeat)}{/if}
        <div class="decision">
          <button class="button" type="button" disabled={submitting} onclick={() => void deny()}>
            Deny
          </button>
          <button
            class="button primary"
            type="button"
            disabled={!selectedSeat?.canActivate || submitting}
            aria-describedby={selectedSeat && !selectedSeat.canActivate ? 'capacity-help' : undefined}
            onclick={() => void approve()}
          >
            {submitting ? 'Submitting…' : 'Approve'}
          </button>
        </div>
      {/if}
    {/if}
  </section>
{/if}

{#snippet request({ installation, requestedAt }: DeviceAuthorizationApproval)}
  <div class="request">
    <div class="code"><span class="caption">Code</span><code>{userCode}</code></div>
    <dl class="facts">
      <div><dt class="caption">Device</dt><dd>{installation.displayName}</dd></div>
      <div>
        <dt class="caption">System</dt>
        <dd>{installation.platform} · {installation.architecture}</dd>
      </div>
      <div><dt class="caption">Version</dt><dd>{installation.styrhousVersion}</dd></div>
      <div><dt class="caption">Requested</dt><dd>{formatMinutesAgo(requestedAt)}</dd></div>
    </dl>
  </div>
{/snippet}

{#snippet seatDetails(seat: DeviceAuthorizationSeat)}
  <span><strong>{seat.name}</strong><small>{seatDescription(seat)}</small></span>
{/snippet}

{#snippet seatChoice(seats: readonly DeviceAuthorizationSeat[])}
  <fieldset>
    <legend>{seats.length > 1 ? 'Use seat from' : 'Uses your seat from'}</legend>
    {#each seats as seat (seat.seatId)}
      {#if seats.length > 1}
        <label class="seat" class:selected={selectedSeatId === seat.seatId}>
          <input
            type="radio"
            name="authorization-seat"
            value={seat.seatId}
            bind:group={selectedSeatId}
            disabled={submitting}
          />
          {@render seatDetails(seat)}
        </label>
      {:else}
        <div class="seat">{@render seatDetails(seat)}</div>
      {/if}
    {/each}
  </fieldset>
{/snippet}

{#snippet fullSeat(seat: DeviceAuthorizationSeat)}
  <section class="full-seat" aria-labelledby="capacity-heading">
    <h2 id="capacity-heading">Make room before approving</h2>
    <p id="capacity-help">
      Remove a device below or choose another seat. Devices inactive for seven days can be replaced
      automatically.
    </p>
    <ul>
      {#each seat.activeDevices as device (device.activationId)}
        <DeviceRow
          {device}
          disabled={busyActivationId !== null || submitting}
          busy={busyActivationId === device.activationId}
          onrevoke={() => void revoke(device)}
        />
      {/each}
    </ul>
  </section>
{/snippet}

<style>
  .approval {
    --inset: clamp(20px, 6vw, 40px);

    display: flex;
    flex-direction: column;
    gap: 28px;
    width: 100%;
    max-width: 520px;
    margin: 0 auto;
    padding-block: var(--inset);
    box-shadow: var(--shadow-raised);
  }

  .approval > * {
    margin-inline: var(--inset);
  }

  .introduction :global(svg) {
    color: var(--accent-text);
  }

  h1 {
    margin-top: 20px;
    font-size: 24px;
    letter-spacing: -0.02em;
    overflow-wrap: anywhere;
  }

  .introduction p {
    margin-top: 10px;
    color: var(--text-secondary);
    font-size: 15px;
    line-height: 1.6;
  }

  .request {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 20px;
    border: 1px solid var(--divider);
    border-radius: var(--radius-control);
    background: var(--surface-sunken);
  }

  .code {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 4px 12px;
  }

  code {
    font-family: var(--font-mono);
    font-size: 22px;
    font-weight: 500;
    letter-spacing: 0.12em;
  }

  .request .facts {
    gap: 14px 24px;
  }

  .request dd {
    font-size: 14px;
  }

  fieldset {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-width: 0;
    padding: 0;
    border: 0;
  }

  legend {
    padding: 0 0 12px;
    font-size: 14px;
    font-weight: 600;
  }

  .seat {
    display: flex;
    align-items: flex-start;
    gap: 14px;
    padding: 16px;
    border: 1px solid var(--divider);
    border-radius: var(--radius-control);
  }

  label.seat {
    cursor: pointer;
  }

  label.seat:hover {
    background: var(--surface-raised-hover);
  }

  .seat.selected {
    border-color: var(--accent-outline);
    background: var(--accent-tint);
  }

  .seat span {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .seat strong,
  .seat small {
    display: block;
    font-size: 14px;
    font-weight: 600;
  }

  .seat small {
    margin-top: 2px;
    color: var(--text-muted);
    font-size: 13px;
    font-weight: 400;
  }

  .full-seat h2 {
    font-size: 16px;
  }

  .full-seat p {
    margin: 6px 0 20px;
    color: var(--text-secondary);
    font-size: 14px;
  }

  .approval > .decision {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 12px;
    /* The buttons sit in a footer along the card's bottom edge. */
    margin: 4px 0 calc(-1 * var(--inset));
    padding: 20px var(--inset);
    border-top: 1px solid var(--divider);
  }

  @media (max-width: 479.98px) {
    .decision .button {
      flex: 1;
    }
  }
</style>
