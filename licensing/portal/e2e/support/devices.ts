import type { Page, Request } from '@playwright/test';
import {
  organizationId,
  organizationSeatId,
  ownerMembershipId,
  personalSeatId
} from './ids.js';

export async function installDeviceApi(page: Page, mutationRequests: Request[] = []) {
  const organization = {
    organizationId,
    billingAccountId: '0191a8f0-1111-7000-8000-000000000010',
    membershipId: ownerMembershipId,
    seatId: organizationSeatId,
    name: 'Northstar Platform',
    role: 'owner',
    productSeatAssigned: false,
    deviceLimit: 3,
    joinedAt: '2026-09-01T10:15:00Z',
    seatCapacity: 5
  };
  const devicesBySeat = new Map([
    [
      personalSeatId,
      [
        {
          activationId: '0191a8f0-1111-7000-8000-000000000021',
          installationId: '0191a8f0-1111-7000-8000-000000000022',
          displayName: 'Laptop',
          platform: 'macOS',
          architecture: 'arm64',
          styrhousVersion: '0.8.0',
          activatedAt: '2026-08-20T14:00:00Z',
          lastSeenAt: '2026-09-04T07:45:00Z'
        }
      ]
    ],
    [
      organizationSeatId,
      [
        {
          activationId: '0191a8f0-1111-7000-8000-000000000023',
          installationId: '0191a8f0-1111-7000-8000-000000000024',
          displayName: 'Workstation 14',
          platform: 'Linux',
          architecture: 'x86_64',
          styrhousVersion: '0.8.0',
          activatedAt: '2026-08-28T09:20:00Z',
          lastSeenAt: '2026-09-04T08:05:00Z'
        }
      ]
    ]
  ]);
  const state: {
    rejectRevocations: boolean;
    rejectReads: boolean;
    readGate: Promise<void> | null;
  } = { rejectRevocations: false, rejectReads: false, readGate: null };

  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (state.rejectReads && request.method() === 'GET') {
      await route.fulfill({ status: 401 });
      return;
    }
    if (state.readGate && request.method() === 'GET') await state.readGate;
    if (path === '/api/organizations') {
      await route.fulfill({
        json: { reasonCode: 'organizations_listed', organizations: [organization] }
      });
      return;
    }
    if (path === '/api/entitlements') {
      await route.fulfill({
        json: {
          entitlements: [
            {
              seatId: personalSeatId,
              billingAccountId: '0191a8f0-1111-7000-8000-000000000030',
              state: 'commercial',
              reasonCode: 'active_subscription',
              isEligible: true,
              validFrom: '2026-09-01T00:00:00Z',
              validUntil: '2026-10-01T00:00:00Z'
            },
            {
              seatId: organizationSeatId,
              billingAccountId: organization.billingAccountId,
              state: 'evaluation',
              reasonCode: 'product_seat_not_assigned',
              isEligible: false,
              validFrom: null,
              validUntil: null
            }
          ]
        }
      });
      return;
    }
    const seatMatch = path.match(/^\/api\/seats\/([^/]+)\/devices$/);
    if (seatMatch) {
      const seatId = seatMatch[1];
      await route.fulfill({
        json: {
          reasonCode: 'devices_listed',
          seatId,
          deviceLimit: 3,
          activeDevices: devicesBySeat.get(seatId) ?? []
        }
      });
      return;
    }
    const activationMatch = path.match(/^\/api\/device-activations\/([^/]+)$/);
    if (activationMatch && request.method() === 'DELETE') {
      if (state.rejectRevocations) {
        await route.fulfill({ status: 404, json: { reasonCode: 'device_not_active' } });
        return;
      }
      mutationRequests.push(request);
      for (const [seatId, devices] of devicesBySeat) {
        devicesBySeat.set(
          seatId,
          devices.filter((device) => device.activationId !== activationMatch[1])
        );
      }
      await route.fulfill({
        json: {
          reasonCode: 'device_revoked',
          activationId: activationMatch[1],
          correlationId: '0191a8f0-1111-7000-8000-000000000031'
        }
      });
      return;
    }

    await route.fulfill({ status: 404, json: { reasonCode: 'not_mocked' } });
  });

  return state;
}
