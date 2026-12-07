import type { Page, Request } from '@playwright/test';

export const userCode = 'ABCD-EFGH';
export const personalSeatId = '0191a8f0-1111-7000-8000-000000000081';
export const organizationSeatId = '0191a8f0-1111-7000-8000-000000000082';

export async function installDeviceAuthorizationApi(page: Page, eligibleSeatCount = 2) {
  const state: {
    approvalReads: number;
    approvalReadCodes: string[];
    approvalRequests: Request[];
    revocationRequests: Request[];
    organizationDevices: Array<{
      activationId: string;
      installationId: string;
      displayName: string;
      platform: string;
      architecture: string;
      styrhousVersion: string;
      activatedAt: string;
      lastSeenAt: string;
    }>;
  } = {
    approvalReads: 0,
    approvalReadCodes: [],
    approvalRequests: [],
    revocationRequests: [],
    organizationDevices: [
      device(1, 'Build host', '2026-08-31T10:15:00Z'),
      device(2, 'Travel laptop', '2026-09-01T08:00:00Z'),
      device(3, 'Office workstation', '2026-09-01T09:30:00Z')
    ]
  };

  await page.route('**/api/device-authorizations/**', async (route) => {
    const request = route.request();
    if (request.method() === 'GET') {
      state.approvalReads += 1;
      state.approvalReadCodes.push(
        decodeURIComponent(new URL(request.url()).pathname.split('/').at(-1) ?? '')
      );
      await route.fulfill({
        json: {
          reasonCode: 'device_authorization_awaiting_approval',
          installation: {
            installationId: '0191a8f0-1111-7000-8000-000000000080',
            displayName: 'Rasmus workstation',
            platform: 'Linux',
            architecture: 'x86_64',
            styrhousVersion: '0.1.0'
          },
          requestedAt: '2026-09-05T09:58:00Z',
          eligibleSeats: [
            {
              seatId: personalSeatId,
              billingAccountId: '0191a8f0-1111-7000-8000-000000000083',
              name: 'Personal seat',
              entitlementState: 'commercial',
              entitlementReasonCode: 'active_subscription',
              validUntil: '2026-10-01T00:00:00Z',
              deviceLimit: 3,
              canActivate: true,
              activeDevices: []
            },
            {
              seatId: organizationSeatId,
              billingAccountId: '0191a8f0-1111-7000-8000-000000000084',
              name: 'Northstar Platform',
              entitlementState: 'commercial',
              entitlementReasonCode: 'active_trial',
              validUntil: '2026-09-19T10:15:00Z',
              deviceLimit: 3,
              canActivate: state.organizationDevices.length < 3,
              activeDevices: state.organizationDevices
            }
          ].slice(0, eligibleSeatCount),
          selectedSeatId: null
        }
      });
      return;
    }

    state.approvalRequests.push(request);
    await route.fulfill({ status: 204 });
  });

  await page.route('**/api/device-activations/*', async (route) => {
    const request = route.request();
    state.revocationRequests.push(request);
    const activationId = new URL(request.url()).pathname.split('/').at(-1);
    state.organizationDevices = state.organizationDevices.filter(
      (candidate) => candidate.activationId !== activationId
    );
    await route.fulfill({
      json: {
        reasonCode: 'device_revoked',
        activationId,
        correlationId: '0191a8f0-1111-7000-8000-000000000091'
      }
    });
  });

  return state;
}

function device(index: number, displayName: string, lastSeenAt: string) {
  const suffix = index.toString().padStart(3, '0');
  return {
    activationId: `0191a8f0-1111-7000-8000-000000000${suffix}`,
    installationId: `0191a8f0-1111-7000-8000-000000001${suffix}`,
    displayName,
    platform: 'Linux',
    architecture: 'x86_64',
    styrhousVersion: '0.1.0',
    activatedAt: '2026-08-01T10:15:00Z',
    lastSeenAt
  };
}
