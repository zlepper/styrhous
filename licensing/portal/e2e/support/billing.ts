import type { Page, Request } from '@playwright/test';
import {
  organizationId,
  organizationSeatId,
  personalSeatId
} from './ids.js';

export async function installBillingApi(page: Page) {
  await page.route('**/api/billing-prices', route => route.fulfill({ json: { prices: [
    { cadence: 'monthly', unitAmount: 1000, currency: 'EUR', taxIncluded: false },
    { cadence: 'annual', unitAmount: 10000, currency: 'EUR', taxIncluded: false }
  ] } }));
  const state: {
    rejectReads: boolean;
    failReads: boolean;
    readGate: Promise<void> | null;
    showCapacityExceededOnly: boolean;
    showSeatlessOnly: boolean;
    showPurchasablePersonalOnly: boolean;
    terminalPersonalStatus: string | null;
    showTerminalOrganizationOnly: boolean;
    checkoutRequests: Request[];
    checkoutGate: Promise<void> | null;
    failNextCheckout: boolean;
    customerPortalRequests: Request[];
    customerPortalGate: Promise<void> | null;
    failNextCustomerPortal: boolean;
    rejectNextCustomerPortalAuthentication: boolean;
    requiredSeatQuantity: number | null;
    seatQuantityRequests: Request[];
    seatQuantityGate: Promise<void> | null;
    failNextSeatQuantity: boolean;
    currentSeatQuantity: number;
    rejectNextSeatQuantityAuthentication: boolean;
    supersedeNextSeatQuantityWith: number | null;
    projectAfterSeatChangeTo: number | null;
    pendingNextSeatQuantity: { paymentUrl: string | null } | null;
    billingAccountReads: number;
  } = {
    rejectReads: false,
    failReads: false,
    readGate: null,
    showCapacityExceededOnly: false,
    showSeatlessOnly: false,
    showPurchasablePersonalOnly: false,
    showTerminalOrganizationOnly: false,
    terminalPersonalStatus: null as string | null,
    checkoutRequests: [],
    checkoutGate: null,
    failNextCheckout: false,
    customerPortalRequests: [],
    customerPortalGate: null,
    failNextCustomerPortal: false,
    rejectNextCustomerPortalAuthentication: false,
    requiredSeatQuantity: null,
    seatQuantityRequests: [],
    seatQuantityGate: null,
    failNextSeatQuantity: false,
    currentSeatQuantity: 6,
    rejectNextSeatQuantityAuthentication: false,
    supersedeNextSeatQuantityWith: null,
    projectAfterSeatChangeTo: null,
    pendingNextSeatQuantity: null,
    billingAccountReads: 0
  };
  const accounts = [
    {
      billingAccountId: '0191a8f0-1111-7000-8000-000000000040',
      accountKind: 'personal',
      organizationId: null,
      organizationName: null,
      organizationRole: null,
      canManageBilling: true,
      canStartCheckout: false,
      assignedSeatCount: 1,
      entitlement: {
        seatId: personalSeatId,
        billingAccountId: '0191a8f0-1111-7000-8000-000000000040',
        state: 'evaluation',
        reasonCode: 'subscription_inactive',
        isEligible: false,
        validFrom: '2026-09-01T00:00:00Z',
        validUntil: '2026-10-01T00:00:00Z'
      },
      trial: null,
      subscription: {
        subscriptionId: '0191a8f0-1111-7000-8000-000000000044',
        status: 'unpaid',
        cadence: 'monthly',
        seatQuantity: 1,
        cancelAtPeriodEnd: false,
        currentPeriodStartedAt: '2026-09-01T00:00:00Z',
        currentPeriodEndsAt: '2026-10-01T00:00:00Z',
        projectedAt: '2026-09-04T08:00:00Z'
      }
    },
    {
      billingAccountId: '0191a8f0-1111-7000-8000-000000000042',
      accountKind: 'organization',
      organizationId,
      organizationName: 'Northstar Platform',
      organizationRole: 'admin',
      canManageBilling: false,
      canStartCheckout: false,
      assignedSeatCount: 3,
      entitlement: {
        seatId: organizationSeatId,
        billingAccountId: '0191a8f0-1111-7000-8000-000000000042',
        state: 'grace',
        reasonCode: 'subscription_past_due',
        isEligible: true,
        validFrom: '2026-09-01T00:00:00Z',
        validUntil: '2026-10-01T00:00:00Z'
      },
      trial: null,
      subscription: {
        subscriptionId: '0191a8f0-1111-7000-8000-000000000043',
        status: 'past_due',
        cadence: 'annual',
        seatQuantity: 4,
        cancelAtPeriodEnd: false,
        currentPeriodStartedAt: '2026-09-01T00:00:00Z',
        currentPeriodEndsAt: '2026-10-01T00:00:00Z',
        projectedAt: '2026-09-04T08:00:00Z'
      }
    },
    {
      billingAccountId: '0191a8f0-1111-7000-8000-000000000045',
      accountKind: 'organization',
      organizationId: '0191a8f0-1111-7000-8000-000000000046',
      organizationName: 'Release Cooperative',
      organizationRole: 'owner',
      canManageBilling: true,
      canStartCheckout: true,
      assignedSeatCount: 4,
      entitlement: {
        seatId: '0191a8f0-1111-7000-8000-000000000048',
        billingAccountId: '0191a8f0-1111-7000-8000-000000000045',
        state: 'trial',
        reasonCode: 'active_trial',
        isEligible: true,
        validFrom: '2026-08-20T10:15:00Z',
        validUntil: '2026-09-19T10:15:00Z'
      },
      trial: {
        trialId: '0191a8f0-1111-7000-8000-000000000049',
        startedAt: '2026-08-20T10:15:00Z',
        endsAt: '2026-09-19T10:15:00Z',
        terminatedAt: null,
        isActive: true
      },
      subscription: null
    },
    {
      billingAccountId: '0191a8f0-1111-7000-8000-000000000063',
      accountKind: 'organization',
      organizationId: '0191a8f0-1111-7000-8000-000000000064',
      organizationName: 'Growth Studio',
      organizationRole: 'owner',
      canManageBilling: true,
      canStartCheckout: false,
      assignedSeatCount: 5,
      entitlement: {
        seatId: '0191a8f0-1111-7000-8000-000000000065',
        billingAccountId: '0191a8f0-1111-7000-8000-000000000063',
        state: 'commercial',
        reasonCode: 'active_subscription',
        isEligible: true,
        validFrom: '2026-09-01T00:00:00Z',
        validUntil: '2026-10-01T00:00:00Z'
      },
      trial: null,
      subscription: {
        subscriptionId: '0191a8f0-1111-7000-8000-000000000066',
        status: 'active',
        cadence: 'monthly',
        seatQuantity: 6,
        cancelAtPeriodEnd: false,
        currentPeriodStartedAt: '2026-09-01T00:00:00Z',
        currentPeriodEndsAt: '2026-10-01T00:00:00Z',
        projectedAt: '2026-09-04T08:00:00Z'
      }
    }
  ];
  const capacityExceededAccount = {
    ...accounts[1],
    organizationName: 'Capacity Limited',
    entitlement: {
      ...accounts[1].entitlement,
      state: 'evaluation',
      reasonCode: 'subscription_seat_capacity_exceeded',
      isEligible: false
    }
  };
  const seatlessAccount = {
    ...accounts[1],
    organizationName: 'Seatless Operations',
    assignedSeatCount: 0,
    entitlement: {
      ...accounts[1].entitlement,
      state: 'evaluation',
      reasonCode: 'product_seat_not_assigned',
      isEligible: false,
      validFrom: null,
      validUntil: null
    }
  };

  await page.route('**/api/billing-accounts', async (route) => {
    state.billingAccountReads++;
    await state.readGate;
    if (state.rejectReads) {
      await route.fulfill({ status: 401 });
      return;
    }
    if (state.failReads) {
      await route.fulfill({ status: 500 });
      return;
    }

    const listedAccounts = accounts.map((account) =>
      account.organizationName === 'Growth Studio'
        ? {
            ...account,
            subscription: account.subscription
              ? { ...account.subscription, seatQuantity: state.currentSeatQuantity }
              : null
          }
        : account
    );
    const purchasablePersonalAccount = (terminalStatus: string | null) => ({
      ...accounts[0],
      canStartCheckout: true,
      ...(terminalStatus
        ? {
            entitlement: { ...accounts[0].entitlement, reasonCode: 'subscription_inactive' },
            subscription: { ...accounts[0].subscription, status: terminalStatus }
          }
        : {
            entitlement: { ...accounts[0].entitlement, reasonCode: 'no_valid_entitlement' },
            subscription: null
          })
    });
    await route.fulfill({
      json: {
        reasonCode: 'billing_accounts_listed',
        accounts: state.showTerminalOrganizationOnly
          ? [{ ...accounts[3], canStartCheckout: true, subscription: { ...accounts[3].subscription, status: 'canceled' } }]
          : state.showCapacityExceededOnly
          ? [capacityExceededAccount]
          : state.showSeatlessOnly
            ? [seatlessAccount]
          : state.showPurchasablePersonalOnly
            ? [purchasablePersonalAccount(state.terminalPersonalStatus)]
            : listedAccounts
      }
    });
  });

  await page.route('**/api/billing-accounts/*/checkout-sessions', async (route) => {
    const request = route.request();
    state.checkoutRequests.push(request);
    const body = request.postDataJSON() as {
      cadence: 'monthly' | 'annual';
      seatQuantity: number;
    };
    if (state.checkoutGate) await state.checkoutGate;
    if (state.requiredSeatQuantity && body.seatQuantity < state.requiredSeatQuantity) {
      await route.fulfill({
        status: 409,
        json: {
          reasonCode: 'seat_quantity_too_small',
          requiredSeatQuantity: state.requiredSeatQuantity
        }
      });
      return;
    }

    if (state.failNextCheckout) {
      state.failNextCheckout = false;
      await route.fulfill({
        status: 503,
        json: { reasonCode: 'checkout_provider_unavailable' }
      });
      return;
    }

    await route.fulfill({
      json: {
        reasonCode: 'checkout_session_created',
        redirectUrl: 'https://checkout.stripe.test/session'
      }
    });
  });

  await page.route('**/api/billing-accounts/*/customer-portal-sessions', async (route) => {
    const request = route.request();
    state.customerPortalRequests.push(request);
    if (state.customerPortalGate) await state.customerPortalGate;
    if (state.rejectNextCustomerPortalAuthentication) {
      state.rejectNextCustomerPortalAuthentication = false;
      await route.fulfill({ status: 401 });
      return;
    }
    if (state.failNextCustomerPortal) {
      state.failNextCustomerPortal = false;
      await route.fulfill({
        status: 503,
        json: { reasonCode: 'customer_portal_provider_unavailable' }
      });
      return;
    }

    await route.fulfill({
      json: {
        reasonCode: 'customer_portal_session_created',
        redirectUrl: 'https://billing.stripe.test/session'
      }
    });
  });

  await page.route('**/api/billing-accounts/*/seat-quantity', async (route) => {
    const request = route.request();
    state.seatQuantityRequests.push(request);
    const body = request.postDataJSON() as { seatQuantity: number };
    if (state.seatQuantityGate) await state.seatQuantityGate;
    if (state.rejectNextSeatQuantityAuthentication) {
      state.rejectNextSeatQuantityAuthentication = false;
      await route.fulfill({ status: 401 });
      return;
    }
    if (state.requiredSeatQuantity && body.seatQuantity < state.requiredSeatQuantity) {
      await route.fulfill({
        status: 409,
        json: {
          reasonCode: 'seat_quantity_too_small',
          requiredSeatQuantity: state.requiredSeatQuantity
        }
      });
      return;
    }
    if (state.supersedeNextSeatQuantityWith) {
      const supersededQuantity = state.supersedeNextSeatQuantityWith;
      state.currentSeatQuantity = state.projectAfterSeatChangeTo ?? supersededQuantity;
      state.supersedeNextSeatQuantityWith = null;
      state.projectAfterSeatChangeTo = null;
      await route.fulfill({
        status: 409,
        json: {
          reasonCode: 'subscription_quantity_changed',
          seatQuantity: supersededQuantity
        }
      });
      return;
    }
    if (state.failNextSeatQuantity) {
      state.failNextSeatQuantity = false;
      await route.fulfill({
        status: 503,
        json: { reasonCode: 'seat_quantity_provider_unavailable' }
      });
      return;
    }

    if (state.pendingNextSeatQuantity) {
      const { paymentUrl } = state.pendingNextSeatQuantity;
      state.pendingNextSeatQuantity = null;
      await route.fulfill({
        json: {
          reasonCode: 'seat_quantity_pending_payment',
          seatQuantity: body.seatQuantity,
          paymentUrl
        }
      });
      return;
    }

    state.currentSeatQuantity = state.projectAfterSeatChangeTo ?? body.seatQuantity;
    state.projectAfterSeatChangeTo = null;
    await route.fulfill({
      json: { reasonCode: 'seat_quantity_changed', seatQuantity: body.seatQuantity }
    });
  });

  await page.route('https://checkout.stripe.test/session', async (route) => {
    await route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><title>Checkout</title><h1>Checkout</h1>'
    });
  });

  await page.route('https://billing.stripe.test/session', async (route) => {
    await route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><title>Billing</title><h1>Stripe billing management</h1>'
    });
  });

  return state;
}
