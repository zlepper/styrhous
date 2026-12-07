import type { Page, Request } from '@playwright/test';
import {
  adminMembershipId,
  createdOrganizationId,
  createdOwnerMembershipId,
  memberMembershipId,
  organizationId,
  organizationSeatId,
  ownerMembershipId,
  peerAdminMembershipId
} from './ids.js';

export async function installOrganizationApi(
  page: Page,
  mutationRequests: Request[] = [],
  actorRole: 'owner' | 'admin' | 'member' = 'owner'
) {
  const currentMembershipId =
    actorRole === 'owner'
      ? ownerMembershipId
      : actorRole === 'admin'
        ? adminMembershipId
        : memberMembershipId;
  const organizations: Array<{
    organizationId: string;
    billingAccountId: string;
    membershipId: string;
    seatId: string;
    name: string;
    role: string;
    productSeatAssigned: boolean;
    deviceLimit: number;
    joinedAt: string;
    seatCapacity: number | null;
  }> = [
    {
      organizationId,
      billingAccountId: '0191a8f0-1111-7000-8000-000000000010',
      membershipId: currentMembershipId,
      seatId:
        actorRole === 'owner'
          ? organizationSeatId
          : actorRole === 'admin'
            ? '0191a8f0-1111-7000-8000-000000000017'
            : '0191a8f0-1111-7000-8000-000000000013',
      name: 'Northstar Platform',
      role: actorRole,
      productSeatAssigned: actorRole === 'owner',
      deviceLimit: 3,
      joinedAt: '2026-09-01T10:15:00Z',
      seatCapacity: 5
    }
  ];
  const members = [
    {
      membershipId: ownerMembershipId,
      userId: '0191a8f0-1111-7000-8000-000000000011',
      seatId: organizationSeatId,
      email: 'owner@example.com',
      role: 'owner',
      productSeatAssigned: true,
      deviceLimit: 3,
      joinedAt: '2026-09-01T10:15:00Z'
    },
    ...(actorRole === 'admin'
      ? [
          {
            membershipId: adminMembershipId,
            userId: '0191a8f0-1111-7000-8000-000000000018',
            seatId: '0191a8f0-1111-7000-8000-000000000017',
            email: 'current-admin@example.com',
            role: 'admin',
            productSeatAssigned: false,
            deviceLimit: 3,
            joinedAt: '2026-09-02T08:00:00Z'
          },
          {
            membershipId: peerAdminMembershipId,
            userId: '0191a8f0-1111-7000-8000-000000000019',
            seatId: '0191a8f0-1111-7000-8000-000000000020',
            email: 'peer-admin@example.com',
            role: 'admin',
            productSeatAssigned: false,
            deviceLimit: 3,
            joinedAt: '2026-09-02T08:15:00Z'
          }
        ]
      : []),
    {
      membershipId: memberMembershipId,
      userId: '0191a8f0-1111-7000-8000-000000000012',
      seatId: '0191a8f0-1111-7000-8000-000000000013',
      email: 'member@example.com',
      role: 'member',
      productSeatAssigned: false,
      deviceLimit: 3,
      joinedAt: '2026-09-02T08:30:00Z'
    }
  ];
  const invitations = [
    {
      invitationId: '0191a8f0-1111-7000-8000-000000000014',
      createdByUserId: '0191a8f0-1111-7000-8000-000000000011',
      email: 'invitee@example.com',
      role: 'member',
      assignProductSeat: false,
      createdAt: '2026-09-03T09:00:00Z',
      lastSentAt: '2026-09-03T09:00:00Z',
      expiresAt: '2026-09-10T09:00:00Z',
      emailDelivered: true
    }
  ];
  const createdMembers = [
    {
      membershipId: createdOwnerMembershipId,
      userId: '0191a8f0-1111-7000-8000-000000000011',
      seatId: '0191a8f0-1111-7000-8000-000000000036',
      email: 'owner@example.com',
      role: 'owner',
      productSeatAssigned: true,
      deviceLimit: 3,
      joinedAt: '2026-09-04T13:00:00Z'
    }
  ];

  const state: {
    organizations: typeof organizations;
    members: typeof members;
    invitations: typeof invitations;
    rejectMutations: boolean;
    rejectReasonCode: string | null;
    validationErrors: Record<string, string[]> | null;
    rejectReads: boolean;
    readGate: Promise<void> | null;
    mutationGate: Promise<void> | null;
    invitationEmailFails: boolean;
  } = {
    organizations,
    members,
    invitations,
    invitationEmailFails: false,
    rejectMutations: false,
    rejectReasonCode: null,
    validationErrors: null,
    rejectReads: false,
    readGate: null,
    mutationGate: null
  };

  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    if (state.rejectReads && request.method() === 'GET') {
      await route.fulfill({ status: 401 });
      return;
    }
    if (state.readGate && request.method() === 'GET') await state.readGate;
    if (state.rejectMutations && request.method() !== 'GET') {
      await route.fulfill({ status: 401 });
      return;
    }
    if (state.rejectReasonCode && request.method() !== 'GET') {
      await route.fulfill({
        status: 409,
        json: { reasonCode: state.rejectReasonCode }
      });
      return;
    }
    if (state.validationErrors && request.method() !== 'GET') {
      await route.fulfill({
        status: 400,
        json: { title: 'Validation failed', errors: state.validationErrors }
      });
      return;
    }
    if (path === '/api/organizations' && request.method() === 'GET') {
      await route.fulfill({ json: { reasonCode: 'organizations_listed', organizations } });
      return;
    }
    if (path === `/api/organizations/${organizationId}/members` && request.method() === 'GET') {
      await route.fulfill({
        json: { reasonCode: 'members_listed', organizationId, members }
      });
      return;
    }
    if (
      path === `/api/organizations/${createdOrganizationId}/members` &&
      request.method() === 'GET'
    ) {
      await route.fulfill({
        json: {
          reasonCode: 'organization_members_listed',
          organizationId: createdOrganizationId,
          members: createdMembers
        }
      });
      return;
    }
    if (
      path === `/api/organizations/${createdOrganizationId}/invitations` &&
      request.method() === 'GET'
    ) {
      await route.fulfill({
        json: {
          reasonCode: 'organization_invitations_listed',
          organizationId: createdOrganizationId,
          invitations: []
        }
      });
      return;
    }
    const invitationMatch = path.match(
      new RegExp(`^/api/organizations/${organizationId}/invitations/([^/]+)(/resend)?$`)
    );
    if (invitationMatch && request.method() === 'POST' && invitationMatch[2] === '/resend') {
      mutationRequests.push(request);
      const invitation = invitations.find(
        (candidate) => candidate.invitationId === invitationMatch[1]
      );
      if (invitation) {
        invitation.lastSentAt = '2026-09-04T12:00:00Z';
        invitation.emailDelivered = !state.invitationEmailFails;
      }
      await route.fulfill({
        json: {
          reasonCode: 'invitation_resent',
          invitationId: invitationMatch[1],
          correlationId: '0191a8f0-1111-7000-8000-000000000032',
          expiresAt: '2026-09-11T12:00:00Z',
          emailDelivered: !state.invitationEmailFails
        }
      });
      return;
    }
    if (invitationMatch && request.method() === 'DELETE') {
      mutationRequests.push(request);
      const invitationIndex = invitations.findIndex(
        (candidate) => candidate.invitationId === invitationMatch[1]
      );
      if (invitationIndex >= 0) invitations.splice(invitationIndex, 1);
      await route.fulfill({
        json: {
          reasonCode: 'invitation_cancelled',
          invitationId: invitationMatch[1],
          correlationId: '0191a8f0-1111-7000-8000-000000000033'
        }
      });
      return;
    }
    if (
      path === `/api/organizations/${organizationId}/invitations` &&
      request.method() === 'GET'
    ) {
      await route.fulfill({
        json: { reasonCode: 'invitations_listed', organizationId, invitations }
      });
      return;
    }
    if (
      path ===
        `/api/organizations/${organizationId}/members/${memberMembershipId}/transfer-ownership` &&
      request.method() === 'POST'
    ) {
      mutationRequests.push(request);
      const owner = members.find((candidate) => candidate.membershipId === ownerMembershipId);
      const member = members.find((candidate) => candidate.membershipId === memberMembershipId);
      if (owner) owner.role = 'admin';
      if (member) member.role = 'owner';
      organizations[0].role = 'admin';
      await route.fulfill({
        json: {
          reasonCode: 'organization_ownership_transferred',
          organizationId,
          previousOwnerMembershipId: ownerMembershipId,
          ownerMembershipId: memberMembershipId,
          correlationId: '0191a8f0-1111-7000-8000-000000000034'
        }
      });
      return;
    }
    if (
      path === `/api/organizations/${organizationId}/members/${memberMembershipId}` &&
      request.method() === 'DELETE'
    ) {
      mutationRequests.push(request);
      const memberIndex = members.findIndex(
        (candidate) => candidate.membershipId === memberMembershipId
      );
      if (memberIndex >= 0) members.splice(memberIndex, 1);
      await route.fulfill({
        json: {
          reasonCode: 'organization_member_removed',
          organizationId,
          membershipId: memberMembershipId,
          correlationId: '0191a8f0-1111-7000-8000-000000000035'
        }
      });
      return;
    }
    if (
      path === `/api/organizations/${organizationId}/invitations` &&
      request.method() === 'POST'
    ) {
      mutationRequests.push(request);
      if (state.mutationGate) await state.mutationGate;
      const body = request.postDataJSON() as {
        email: string;
        role: 'admin' | 'member';
        assignProductSeat: boolean;
      };
      invitations.push({
        invitationId: '0191a8f0-1111-7000-8000-000000000015',
        createdByUserId: '0191a8f0-1111-7000-8000-000000000011',
        email: body.email,
        role: body.role,
        assignProductSeat: body.assignProductSeat,
        createdAt: '2026-09-04T11:00:00Z',
        lastSentAt: '2026-09-04T11:00:00Z',
        expiresAt: '2026-09-11T11:00:00Z',
        emailDelivered: !state.invitationEmailFails
      });
      await route.fulfill({
        status: 201,
        json: {
          reasonCode: 'invitation_created',
          invitationId: '0191a8f0-1111-7000-8000-000000000015',
          correlationId: '0191a8f0-1111-7000-8000-000000000016',
          expiresAt: '2026-09-11T11:00:00Z',
          emailDelivered: !state.invitationEmailFails
        }
      });
      return;
    }
    if (path === '/api/organizations' && request.method() === 'POST') {
      mutationRequests.push(request);
      const body = request.postDataJSON() as { name: string };
      organizations.push({
        organizationId: createdOrganizationId,
        billingAccountId: '0191a8f0-1111-7000-8000-000000000037',
        membershipId: createdOwnerMembershipId,
        seatId: '0191a8f0-1111-7000-8000-000000000036',
        name: body.name,
        role: 'owner',
        productSeatAssigned: true,
        deviceLimit: 3,
        joinedAt: '2026-09-04T13:00:00Z',
        seatCapacity: 5
      });
      await route.fulfill({
        status: 201,
        json: {
          userId: '0191a8f0-1111-7000-8000-000000000011',
          organizationId: createdOrganizationId,
          billingAccountId: '0191a8f0-1111-7000-8000-000000000037',
          ownerMembershipId: createdOwnerMembershipId,
          seatId: '0191a8f0-1111-7000-8000-000000000036',
          correlationId: '0191a8f0-1111-7000-8000-000000000038',
          trialStarted: true
        }
      });
      return;
    }
    if (
      path.match(
        new RegExp(`^/api/organizations/${organizationId}/members/([^/]+)/seat$`)
      ) &&
      request.method() === 'PATCH'
    ) {
      mutationRequests.push(request);
      const membershipId = path.split('/').at(-2) ?? '';
      const body = request.postDataJSON() as { assigned: boolean };
      const member = members.find((candidate) => candidate.membershipId === membershipId);
      if (member) member.productSeatAssigned = body.assigned;
      if (organizations[0].membershipId === membershipId) {
        organizations[0].productSeatAssigned = body.assigned;
      }
      await route.fulfill({
        json: {
          reasonCode: body.assigned
            ? 'organization_member_seat_assigned'
            : 'organization_member_seat_unassigned',
          organizationId,
          membershipId,
          userId: member?.userId,
          seatId: member?.seatId,
          assigned: body.assigned,
          deviceLimit: member?.deviceLimit,
          correlationId: '0191a8f0-1111-7000-8000-000000000039',
          changedAt: '2026-09-04T14:00:00Z'
        }
      });
      return;
    }
    if (
      path ===
        `/api/organizations/${organizationId}/members/${memberMembershipId}/role` &&
      request.method() === 'PATCH'
    ) {
      mutationRequests.push(request);
      const body = request.postDataJSON() as { role: 'admin' | 'member' };
      const member = members.find((candidate) => candidate.membershipId === memberMembershipId);
      if (member) member.role = body.role;
      await route.fulfill({
        json: {
          reasonCode: 'member_role_changed',
          organizationId,
          membershipId: memberMembershipId,
          role: body.role
        }
      });
      return;
    }

    await route.fulfill({ status: 404, json: { reasonCode: 'not_mocked' } });
  });

  return state;
}
