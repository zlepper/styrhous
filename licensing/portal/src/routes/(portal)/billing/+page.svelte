<script lang="ts">
  import { onDestroy, onMount, tick } from 'svelte';
  import PageHeading from '#lib/components/PageHeading.svelte';
  import SignInCard, { type SignInContext } from '#lib/components/SignInCard.svelte';
  import StatePanel from '#lib/components/StatePanel.svelte';
  import StatusPill from '#lib/components/StatusPill.svelte';
  import {
    billingErrorDetails,
    createPortalApi,
    PortalApiError,
    PortalAuthenticationRequiredError,
    portalErrorMessage,
    type BillingAccount,
    type BillingCadence,
    type BillingPrice,
    type BillingSeatQuantityChange
  } from '#lib/api.js';
  import Icon from '#lib/components/Icon.svelte';
  import SelectControl from '#lib/components/SelectControl.svelte';
  import { daysUntil, formatUtcDate } from '#lib/date.js';
  import { entitlementLabel, entitlementTone } from '#lib/entitlements.js';

  const api = createPortalApi();

  let accounts = $state<readonly BillingAccount[]>([]);
  // Personal use is free, so a personal account only matters once it has a subscription.
  const listedAccounts = $derived(
    accounts.filter((account) => account.accountKind === 'organization' || account.subscription)
  );
  let prices = $state<readonly BillingPrice[]>([]);
  let loadingPrices = $state(true);
  let loading = $state(true);
  let signIn = $state<SignInContext | null>(null);
  let pageError = $state<string | null>(null);
  let accountLoad = 0;
  let checkoutDrafts = $state<Record<string, CheckoutDraft>>({});
  let seatQuantityDrafts = $state<Record<string, SeatQuantityDraft>>({});
  let customerPortalStates = $state<Record<string, CustomerPortalState>>({});
  let checkoutReturnMessage = $state<CheckoutReturnMessage | null>(null);
  const billingRequestControllers = new Set<AbortController>();
  let pageActive = true;

  type CheckoutDraft = {
    cadence: BillingCadence;
    seatQuantity: number;
    pending: boolean;
    error: string | null;
  };

  type CheckoutReturnMessage = {
    message: string;
    tone: 'success' | 'notice';
  };

  type CustomerPortalState = {
    pending: boolean;
    error: string | null;
  };

  type SeatQuantityDraft = {
    seatQuantity: number;
    pending: boolean;
    error: string | null;
    success: string | null;
    paymentUrl: string | null;
  };

  onMount(() => {
    checkoutReturnMessage = checkoutReturnMessageFrom(window.location.search);
    void loadAccounts();
  });

  async function loadPrices() {
    loadingPrices = true;
    try {
      const loaded = await api.listBillingPrices();
      if (pageActive) prices = loaded;
    } catch {
      // Price discovery must not prevent account management or checkout.
    } finally {
      if (pageActive) loadingPrices = false;
    }
  }

  function priceFor(cadence: BillingCadence) {
    const price = prices.find((candidate) => candidate.cadence === cadence);
    if (!price) return null;
    const formatter = new Intl.NumberFormat('en', {
      style: 'currency',
      currency: price.currency,
      trailingZeroDisplay: 'stripIfInteger'
    });
    // Stripe amounts are in the currency's minor unit (cents for EUR, whole yen for JPY).
    const unitAmount =
      price.unitAmount / 10 ** (formatter.resolvedOptions().maximumFractionDigits ?? 2);
    return { ...price, format: (quantity: number) => formatter.format(unitAmount * quantity) };
  }

  function priceLabel(draft: CheckoutDraft) {
    const price = priceFor(draft.cadence);
    if (!price) return loadingPrices ? 'Loading price…' : 'Price available at checkout.';
    const period = draft.cadence === 'monthly' ? 'month' : 'year';
    const tax =
      price.taxIncluded === null
        ? 'tax confirmed at checkout'
        : price.taxIncluded
          ? 'tax included'
          : 'before tax';
    return `${price.format(draft.seatQuantity)} / ${period} · ${price.format(1)} per seat · ${tax}`;
  }

  onDestroy(() => {
    pageActive = false;
    for (const controller of billingRequestControllers) controller.abort();
    billingRequestControllers.clear();
  });

  async function loadAccounts(): Promise<readonly BillingAccount[] | null> {
    const load = ++accountLoad;
    loading = true;
    signIn = null;
    pageError = null;
    try {
      const loadedAccounts = await api.listBillingAccounts();
      if (load !== accountLoad) return null;

      accounts = loadedAccounts;
      if (prices.length === 0) void loadPrices();
      checkoutDrafts = Object.fromEntries(
        loadedAccounts
          .filter((account) => account.canStartCheckout)
          .map((account) => [account.billingAccountId, createCheckoutDraft(account)])
      );
      const existingSeatQuantityDrafts = seatQuantityDrafts;
      seatQuantityDrafts = Object.fromEntries(
        loadedAccounts
          .filter((account) =>
            account.canManageBilling
            && account.accountKind === 'organization'
            && account.subscription !== null
          )
          .map((account) => [
            account.billingAccountId,
            refreshSeatQuantityDraft(
              account,
              existingSeatQuantityDrafts[account.billingAccountId]
            )
          ])
      );
      customerPortalStates = Object.fromEntries(
        loadedAccounts
          .filter((account) => account.canManageBilling && account.subscription !== null)
          .map((account) => [account.billingAccountId, { pending: false, error: null }])
      );
      return loadedAccounts;
    } catch (error) {
      if (load !== accountLoad) return null;
      if (error instanceof PortalAuthenticationRequiredError) signIn = 'default';
      pageError = portalErrorMessage(error);
      clearBillingState();
      return null;
    } finally {
      if (load === accountLoad) loading = false;
    }
  }

  function accountName(account: BillingAccount) {
    return account.organizationName ?? 'Personal plan';
  }

  function needsPayment(account: BillingAccount) {
    return ['past_due', 'unpaid', 'incomplete'].includes(account.subscription?.status ?? '');
  }

  /** The date that matters most for the account's current state. */
  function accessWindow({ entitlement }: BillingAccount) {
    const { reasonCode, isEligible, validFrom, validUntil } = entitlement;
    if (reasonCode.endsWith('_not_started') && validFrom) {
      return { label: 'Period starts', value: validFrom };
    }
    if (!validUntil) return null;
    if (reasonCode === 'active_trial') return { label: 'Trial ends', value: validUntil };
    if (reasonCode === 'active_subscription') return { label: 'Renews', value: validUntil };
    if (isEligible) return { label: 'Access until', value: validUntil };
    return {
      label: reasonCode.endsWith('_expired') ? 'Period ended' : 'Billing period ends',
      value: validUntil
    };
  }

  function accountDescription(account: BillingAccount) {
    if (account.accountKind === 'personal') return 'Personal · One seat';
    const roles = { owner: 'an owner', admin: 'an admin', member: 'a member' } as const;
    return `Organization · You are ${roles[account.organizationRole ?? 'member']}`;
  }

  function createCheckoutDraft(account: BillingAccount): CheckoutDraft {
    return {
      cadence: 'monthly',
      seatQuantity: account.accountKind === 'personal' ? 1 : Math.max(1, account.assignedSeatCount),
      pending: false,
      error: null
    };
  }

  const clearedSeatFeedback = { error: null, success: null, paymentUrl: null } as const;

  function createSeatQuantityDraft(account: BillingAccount): SeatQuantityDraft {
    return {
      seatQuantity: account.subscription?.seatQuantity ?? 1,
      pending: false,
      ...clearedSeatFeedback
    };
  }

  /** The confirmation for a seat change, given the quantity the server now reports. */
  function seatChangeFeedback(result: BillingSeatQuantityChange, authoritativeQuantity: number) {
    if (result.reasonCode === 'seat_quantity_pending_payment') {
      const paymentUrl = result.paymentUrl?.startsWith('https://') ? result.paymentUrl : null;
      return {
        success: `Payment for ${result.seatQuantity} seats is pending. The seats are added once it is paid${paymentUrl ? '.' : ' from Manage payment and invoices.'}`,
        paymentUrl
      };
    }
    return {
      success: authoritativeQuantity === result.seatQuantity
        ? `Seats changed to ${result.seatQuantity}.`
        : null,
      paymentUrl: null
    };
  }

  function refreshSeatQuantityDraft(
    account: BillingAccount,
    existing: SeatQuantityDraft | undefined
  ): SeatQuantityDraft {
    if (!existing) return createSeatQuantityDraft(account);

    existing.seatQuantity = account.subscription?.seatQuantity ?? 1;
    Object.assign(existing, clearedSeatFeedback);
    return existing;
  }

  function updateCadence(draft: CheckoutDraft, cadence: BillingCadence) {
    draft.cadence = cadence;
    draft.error = null;
  }

  function updateSeatQuantity(draft: CheckoutDraft, value: string) {
    draft.seatQuantity = Number(value);
    draft.error = null;
  }

  function updateSubscriptionSeatQuantity(draft: SeatQuantityDraft, value: string) {
    draft.seatQuantity = Number(value);
    Object.assign(draft, clearedSeatFeedback);
  }

  async function changeSubscriptionSeatQuantity(
    account: BillingAccount,
    draft: SeatQuantityDraft
  ) {
    if (draft.pending) return;

    const controller = new AbortController();
    billingRequestControllers.add(controller);
    draft.pending = true;
    Object.assign(draft, clearedSeatFeedback);
    try {
      const result = await api.changeSeatQuantity(
        account.billingAccountId,
        draft.seatQuantity,
        controller.signal
      );
      if (!pageActive || controller.signal.aborted) return;
      const refreshedAccounts = await loadAccounts();
      if (!pageActive || !refreshedAccounts) return;

      const authoritativeQuantity = refreshedAccounts.find(
        (candidate) => candidate.billingAccountId === account.billingAccountId
      )?.subscription?.seatQuantity;
      if (authoritativeQuantity !== undefined) {
        const update = {
          seatQuantity: authoritativeQuantity,
          ...seatChangeFeedback(result, authoritativeQuantity)
        };
        // A reload can replace the account's draft; keep both in step.
        for (const target of new Set([draft, seatQuantityDrafts[account.billingAccountId]])) {
          if (target) Object.assign(target, update);
        }
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof PortalAuthenticationRequiredError) {
        showExpiredSession();
        return;
      }

      if (error instanceof PortalApiError) {
        const details = billingErrorDetails(error);
        if (details.requiredSeatQuantity
          && details.requiredSeatQuantity > draft.seatQuantity) {
          draft.seatQuantity = details.requiredSeatQuantity;
        }

        if (error.reasonCode === 'subscription_quantity_changed'
          && details.seatQuantity) {
          const refreshedAccounts = await loadAccounts();
          if (!pageActive || !refreshedAccounts) return;
          const authoritativeQuantity = refreshedAccounts.find(
            (candidate) => candidate.billingAccountId === account.billingAccountId
          )?.subscription?.seatQuantity;
          const refreshedDraft = seatQuantityDrafts[account.billingAccountId];
          if (refreshedDraft) {
            if (authoritativeQuantity !== undefined) {
              refreshedDraft.seatQuantity = authoritativeQuantity;
            }
            refreshedDraft.error = portalErrorMessage(error);
          }
          await focusSeatQuantityError(account);
          return;
        }
      }

      draft.error = portalErrorMessage(error);
      await focusSeatQuantityError(account);
    } finally {
      billingRequestControllers.delete(controller);
      if (pageActive) draft.pending = false;
    }
  }

  async function focusSeatQuantityError(account: BillingAccount) {
    await tick();
    document.getElementById(seatQuantityErrorId(account))?.focus();
  }

  async function startCheckout(account: BillingAccount, draft: CheckoutDraft) {
    if (draft.pending) return;

    draft.pending = true;
    draft.error = null;
    try {
      const session = await api.createCheckoutSession(
        account.billingAccountId,
        draft.cadence,
        draft.seatQuantity
      );
      window.location.assign(session.redirectUrl);
    } catch (error) {
      if (error instanceof PortalAuthenticationRequiredError) {
        showExpiredSession();
        return;
      }

      if (error instanceof PortalApiError) {
        const details = billingErrorDetails(error);
        if (details.requiredSeatQuantity && details.requiredSeatQuantity > draft.seatQuantity) {
          draft.seatQuantity = details.requiredSeatQuantity;
        }
      }
      draft.error = portalErrorMessage(error);
      await tick();
      document.getElementById(checkoutErrorId(account))?.focus();
    } finally {
      draft.pending = false;
    }
  }

  function checkoutErrorId(account: BillingAccount) {
    return `checkout-error-${account.billingAccountId}`;
  }

  async function openCustomerPortal(account: BillingAccount, state: CustomerPortalState) {
    if (state.pending) return;

    const controller = new AbortController();
    billingRequestControllers.add(controller);
    state.pending = true;
    state.error = null;
    try {
      const session = await api.createCustomerPortalSession(
        account.billingAccountId,
        controller.signal
      );
      if (!pageActive || controller.signal.aborted) return;
      window.location.assign(session.redirectUrl);
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof PortalAuthenticationRequiredError) {
        showExpiredSession();
        return;
      }

      state.error = portalErrorMessage(error);
      await tick();
      document.getElementById(customerPortalErrorId(account))?.focus();
    } finally {
      billingRequestControllers.delete(controller);
      if (pageActive) state.pending = false;
    }
  }

  function showExpiredSession() {
    signIn = 'expired';
    clearBillingState();
  }

  function clearBillingState() {
    accounts = [];
    checkoutDrafts = {};
    seatQuantityDrafts = {};
    customerPortalStates = {};
  }

  function customerPortalErrorId(account: BillingAccount) {
    return `customer-portal-error-${account.billingAccountId}`;
  }

  function seatQuantityErrorId(account: BillingAccount) {
    return `seat-quantity-error-${account.billingAccountId}`;
  }

  function seatQuantitySuccessId(account: BillingAccount) {
    return `seat-quantity-success-${account.billingAccountId}`;
  }

  function checkoutReturnMessageFrom(search: string) {
    const result = new URLSearchParams(search).get('checkout');
    if (result === 'success') {
      return {
        message: 'Checkout completed. Your billing status will update after payment is confirmed.',
        tone: 'success' as const
      };
    }

    if (result === 'cancelled') {
      return {
        message: 'Checkout was cancelled. No subscription changes were made.',
        tone: 'notice' as const
      };
    }

    return null;
  }
</script>

<svelte:head>
  <title>Billing · Styrhous</title>
</svelte:head>

{#if signIn}
  <SignInCard context={signIn} onretry={() => void loadAccounts()} />
{:else}
  <PageHeading title="Billing" description="Subscriptions for the organizations you manage." />

  {#if checkoutReturnMessage}
    <p class={['message', checkoutReturnMessage.tone]} role="status">{checkoutReturnMessage.message}</p>
  {/if}

  {#if loading}
    <StatePanel
      busy
      heading="Loading billing accounts"
      message="Loading trials, subscriptions, and seat assignments."
    />
  {:else if pageError}
    <StatePanel tone="error" heading="Billing could not be loaded" message={pageError}>
      <button class="button" type="button" onclick={() => void loadAccounts()}>Try again</button>
    </StatePanel>
  {:else if listedAccounts.length === 0}
    <StatePanel
      heading="No organizations yet"
      message="Create an organization to start a free trial or buy seats for your team."
    >
      <a class="button primary" href="/organizations">Create an organization</a>
    </StatePanel>
  {:else}
    {#each listedAccounts as account (account.billingAccountId)}
      {@render accountCard(account)}
    {/each}
  {/if}

  <p class="free-use">
    Using Styrhous personally, or at a company under 250 people and €10M revenue? It's free, no
    subscription needed.
  </p>
{/if}

{#snippet accountCard(account: BillingAccount)}
  {@const name = accountName(account)}
  {@const window = accessWindow(account)}
  {@const cadence = account.subscription?.cadence}
  {@const seatPrice = cadence ? priceFor(cadence) : null}
  {@const draft = checkoutDrafts[account.billingAccountId]}
  {@const seatDraft = seatQuantityDrafts[account.billingAccountId]}
  {@const portalState = customerPortalStates[account.billingAccountId]}
  <article class="panel" aria-labelledby={`billing-${account.billingAccountId}`}>
    <div class="panel-section panel-heading">
      <div>
        <h2 id={`billing-${account.billingAccountId}`}>{name}</h2>
        <p class="muted">{accountDescription(account)}</p>
      </div>
      <div class="statuses">
        <StatusPill tone={entitlementTone(account.entitlement)}>
          {entitlementLabel(account.entitlement.reasonCode)}
        </StatusPill>
        {#if needsPayment(account) && account.entitlement.reasonCode !== 'subscription_past_due'}
          <StatusPill tone="warning">
            {account.subscription?.status === 'incomplete' ? 'Payment incomplete' : 'Payment overdue'}
          </StatusPill>
        {/if}
      </div>
    </div>

    <div class="panel-section details">
      <dl class="facts">
        {#if cadence}
          <div><dt class="caption">Plan</dt><dd>{cadence === 'monthly' ? 'Monthly' : 'Yearly'}</dd></div>
        {/if}
        {#if window}
          <div>
            <dt class="caption">{window.label}</dt>
            <dd><time datetime={window.value}>{formatUtcDate(window.value)}</time></dd>
          </div>
        {/if}
        {#if account.entitlement.reasonCode === 'active_trial' && window}
          <div><dt class="caption">Days left</dt><dd>{daysUntil(window.value)}</dd></div>
        {/if}
        <div>
          <dt class="caption">Seats</dt>
          <dd>
            {account.subscription
              ? `${account.assignedSeatCount} of ${account.subscription.seatQuantity} assigned`
              : `${account.assignedSeatCount} assigned`}
          </dd>
        </div>
        {#if seatPrice && account.subscription}
          <div>
            <dt class="caption">Price</dt>
            <dd>{seatPrice.format(1)} × {account.subscription.seatQuantity}</dd>
          </div>
        {/if}
      </dl>

      {#if account.canStartCheckout && draft}
        {@render checkoutForm(account, name, draft)}
      {:else if account.canManageBilling && account.accountKind === 'organization' && seatDraft}
        {@render seatsForm(account, name, seatDraft)}
      {:else if !account.canManageBilling}
        <p class="muted form">Only the owner can change billing.</p>
      {:else if !account.subscription}
        <p class="muted form">No billing changes are available for this plan.</p>
      {/if}
    </div>

    {#if portalState}
      <form
        class="panel-section management"
        aria-label={`Manage billing for ${name}`}
        aria-busy={portalState.pending}
        aria-describedby={portalState.error ? customerPortalErrorId(account) : undefined}
        onsubmit={(event) => {
          event.preventDefault();
          void openCustomerPortal(account, portalState);
        }}
      >
        <p>Payment, invoices and cancellation are handled by Link.</p>
        <button class="button" type="submit" aria-disabled={portalState.pending}>
          {#if portalState.pending}
            Opening billing…
          {:else}
            Manage payment and invoices<Icon name="external" size={14} />
          {/if}
        </button>
        <span class="visually-hidden" aria-live="polite">
          {portalState.pending ? `Opening billing for ${name}` : ''}
        </span>
        {#if portalState.error}
          <p id={customerPortalErrorId(account)} class="message error" role="alert" tabindex="-1">
            {portalState.error}
          </p>
        {/if}
      </form>
    {/if}
  </article>
{/snippet}

{#snippet checkoutForm(account: BillingAccount, name: string, draft: CheckoutDraft)}
  <form
    class="form"
    aria-label={`Purchase ${name}`}
    aria-busy={draft.pending}
    aria-describedby={draft.error ? checkoutErrorId(account) : undefined}
    onsubmit={(event) => {
      event.preventDefault();
      void startCheckout(account, draft);
    }}
  >
    <div class="fields">
      <div class="field cadence-field">
        <label for={`checkout-cadence-${account.billingAccountId}`}>Billing period</label>
        <SelectControl>
          <select
            id={`checkout-cadence-${account.billingAccountId}`}
            aria-label={`Billing period for ${name}`}
            disabled={draft.pending}
            value={draft.cadence}
            onchange={(event) => updateCadence(draft, event.currentTarget.value as BillingCadence)}
          >
            <option value="monthly">Monthly</option>
            <option value="annual">Yearly</option>
          </select>
        </SelectControl>
      </div>
      {#if account.accountKind === 'organization'}
        <div class="field seats-field">
          <label for={`checkout-seats-${account.billingAccountId}`}>Seats</label>
          <input
            id={`checkout-seats-${account.billingAccountId}`}
            aria-label={`Seats for ${name}`}
            type="number"
            min={Math.max(1, account.assignedSeatCount)}
            step="1"
            required
            disabled={draft.pending}
            value={draft.seatQuantity}
            oninput={(event) => updateSeatQuantity(draft, event.currentTarget.value)}
          />
        </div>
      {/if}
      <button class="button primary" type="submit" aria-disabled={draft.pending}>
        {draft.pending ? 'Opening checkout…' : 'Subscribe'}
      </button>
    </div>
    <p class="hint" aria-live="polite">{priceLabel(draft)}</p>
    {#if draft.error}
      <p id={checkoutErrorId(account)} class="message error" role="alert" tabindex="-1">
        {draft.error}
      </p>
    {/if}
    <span class="visually-hidden" aria-live="polite">
      {draft.pending ? `Opening checkout for ${name}` : ''}
    </span>
  </form>
{/snippet}

{#snippet seatsForm(account: BillingAccount, name: string, draft: SeatQuantityDraft)}
  <form
    class="form"
    aria-label={`Change seats for ${name}`}
    aria-busy={draft.pending}
    aria-describedby={draft.error
      ? seatQuantityErrorId(account)
      : draft.success
        ? seatQuantitySuccessId(account)
        : undefined}
    onsubmit={(event) => {
      event.preventDefault();
      void changeSubscriptionSeatQuantity(account, draft);
    }}
  >
    <div class="fields">
      <div class="field seats-field">
        <label for={`subscription-seats-${account.billingAccountId}`}>Seats</label>
        <input
          id={`subscription-seats-${account.billingAccountId}`}
          aria-label={`Seats for ${name}`}
          type="number"
          min={Math.max(1, account.assignedSeatCount)}
          max="2147483647"
          step="1"
          required
          disabled={draft.pending}
          value={draft.seatQuantity}
          oninput={(event) => updateSubscriptionSeatQuantity(draft, event.currentTarget.value)}
        />
      </div>
      <button class="button" type="submit" aria-disabled={draft.pending}>
        {draft.pending ? 'Updating seats…' : 'Update seats'}
      </button>
    </div>
    <p class="hint">Added seats are billed now. Removed seats drop off at renewal.</p>
    {#if draft.error}
      <p id={seatQuantityErrorId(account)} class="message error" role="alert" tabindex="-1">
        {draft.error}
      </p>
    {/if}
    {#if draft.success}
      <p id={seatQuantitySuccessId(account)} class="message success" role="status">{draft.success}</p>
    {/if}
    {#if draft.paymentUrl}
      <a class="button" href={draft.paymentUrl}>Complete payment</a>
    {/if}
    <span class="visually-hidden" aria-live="polite">
      {draft.pending ? `Changing seats for ${name}` : ''}
    </span>
  </form>
{/snippet}

<style>
  .panel-heading .muted {
    margin-top: 6px;
  }

  .statuses {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .details {
    display: grid;
    gap: 32px 64px;
  }

  /* The facts keep their columns in cards without a form. */
  @media (min-width: 860px) {
    .details {
      grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr);
    }
  }

  .facts {
    align-content: start;
  }

  .form {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 16px;
    min-width: 0;
  }

  .fields {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 12px;
    width: 100%;
  }

  .cadence-field {
    flex: 1 1 140px;
  }

  .seats-field {
    flex: 0 1 140px;
  }

  .hint {
    color: var(--text-muted);
    font-size: 13px;
  }

  .management {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding-block: 20px;
    border-radius: 0 0 var(--radius-panel) var(--radius-panel);
    background: var(--surface-sunken);
    color: var(--text-secondary);
    font-size: 14px;
  }

  .management .message {
    flex-basis: 100%;
  }

  .free-use {
    padding: 16px 20px;
    border: 1px solid var(--divider);
    border-radius: var(--radius-control);
    background: var(--surface-panel);
    color: var(--text-secondary);
    font-size: 14px;
    line-height: 1.6;
  }

  @media (max-width: 479.98px) {
    .cadence-field,
    .seats-field {
      flex: 1 1 120px;
    }

    .fields .button,
    .management .button {
      flex: 1 0 100%;
    }
  }
</style>
