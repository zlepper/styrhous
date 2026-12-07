import type { Page, Request } from '@playwright/test';
import {
  createdOrganizationId,
  memberMembershipId,
  organizationId,
  ownerMembershipId
} from './support/ids.js';
import { installOrganizationApi } from './support/organizations.js';
import { expect, test } from './support/test.js';

function memberRow(page: Page, email: string) {
  return page.getByRole('table', { name: 'Members' }).getByRole('row').filter({ hasText: email });
}

function invitationRow(page: Page, email: string) {
  return page
    .getByRole('region', { name: 'Pending invitations' })
    .getByRole('listitem')
    .filter({ hasText: email });
}

function tile(page: Page, label: string) {
  return page.locator('.tiles > div').filter({ hasText: label }).locator('dd');
}

async function openActions(page: Page, email: string) {
  await page.getByRole('button', { name: `Actions for ${email}`, exact: true }).click();
  const actions = page.getByRole('group', { name: 'Actions', exact: true });
  await expect(actions).toBeVisible();
  return actions;
}

async function chooseAction(page: Page, email: string, action: string) {
  const actions = await openActions(page, email);
  await actions.getByRole('button', { name: action, exact: true }).click();
}

async function actionLabels(page: Page, email: string) {
  const actions = await openActions(page, email);
  const labels = (await actions.getByRole('button').allTextContents()).map((label) => label.trim());
  await page.keyboard.press('Escape');
  return labels;
}

test('manages an organization roster and invitation through the authenticated API', async ({ page }) => {
  const mutationRequests: Request[] = [];
  const state = await installOrganizationApi(page, mutationRequests);

  await page.goto('/organizations');
  await expect(page.getByLabel('Organization', { exact: true })).toHaveValue(organizationId);
  await expect(page.getByRole('table', { name: 'Members' }).getByRole('row')).toHaveCount(3);
  await expect(memberRow(page, 'owner@example.com')).toContainText('(you)');
  await expect(tile(page, 'Seats assigned')).toHaveText('1 of 5');
  await expect(tile(page, 'Members')).toHaveText('2');
  await expect(invitationRow(page, 'invitee@example.com')).toContainText('Member · No seat');
  const memberMenu = page.getByRole('button', { name: 'Actions for member@example.com' });
  await memberMenu.focus();
  await page.keyboard.press('Enter');
  const memberActions = page.getByRole('group', { name: 'Actions', exact: true });
  await expect(memberActions.getByRole('button', { name: 'Make admin' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(memberActions).toBeHidden();
  await expect(memberMenu).toBeFocused();

  await page.getByLabel('Invite by email').fill('new-person@example.com');
  await page.getByLabel('Role', { exact: true }).selectOption('admin');
  await expect(page.getByLabel('Include a seat')).toBeChecked();
  await page.getByLabel('Include a seat').uncheck();
  await page.getByRole('button', { name: 'Send invitation', exact: true }).click();
  await expect(page.getByText('Invitation sent to new-person@example.com.')).toBeVisible();
  await expect(invitationRow(page, 'new-person@example.com')).toBeVisible();
  expect(state.invitations.at(-1)?.assignProductSeat).toBe(false);

  await page.getByRole('button', { name: 'Assign seat to member@example.com' }).click();
  await expect(page.getByText('A seat was assigned to member@example.com.')).toBeVisible();
  expect(
    state.members.find((member) => member.membershipId === memberMembershipId)?.productSeatAssigned
  ).toBe(true);
  await expect(tile(page, 'Seats assigned')).toHaveText('2 of 5');

  await chooseAction(page, 'member@example.com', 'Make admin');
  await expect(page.getByText('member@example.com is now admin.')).toBeVisible();
  expect(state.members.find((member) => member.membershipId === memberMembershipId)?.role).toBe(
    'admin'
  );

  expect(mutationRequests).toHaveLength(3);

  state.rejectMutations = true;
  await chooseAction(page, 'member@example.com', 'Make member');
  await expect(page.getByRole('heading', { name: 'Your session has ended' })).toBeVisible();
});

test('offers an administrator only the operations allowed by backend policy', async ({ page }) => {
  const mutationRequests: Request[] = [];
  await installOrganizationApi(page, mutationRequests, 'admin');

  await page.goto('/organizations');
  await expect(page.getByLabel('Organization', { exact: true })).toHaveValue(organizationId);
  await expect(page.getByText('You have no seat in this organization.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Assign seat to / })).toHaveCount(3);
  await expect(page.getByRole('button', { name: 'Actions for peer-admin@example.com' })).toHaveCount(0);

  expect(await actionLabels(page, 'current-admin@example.com')).toEqual(['Leave Northstar Platform']);

  expect(await actionLabels(page, 'member@example.com')).toEqual(['Remove member']);
  await expect(page.getByRole('button', { name: 'Send invitation', exact: true })).toBeVisible();
});

test('offers an ordinary member only their own membership action', async ({ page }) => {
  const mutationRequests: Request[] = [];
  await installOrganizationApi(page, mutationRequests, 'member');

  await page.goto('/organizations');
  await expect(page.getByText('You have no seat in this organization.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Assign seat to / })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Send invitation', exact: true })).toHaveCount(0);
  await expect(invitationRow(page, 'invitee@example.com')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Actions for owner@example.com' })).toHaveCount(0);

  expect(await actionLabels(page, 'member@example.com')).toEqual(['Leave Northstar Platform']);
});

test('confirms before removing a product seat and retains organization membership', async ({
  page
}) => {
  const mutationRequests: Request[] = [];
  const state = await installOrganizationApi(page, mutationRequests);

  await page.goto('/organizations');
  const row = memberRow(page, 'owner@example.com');

  page.once('dialog', (dialog) => void dialog.dismiss());
  await chooseAction(page, 'owner@example.com', 'Remove seat');
  await expect(row).toContainText('Assigned');
  expect(mutationRequests).toHaveLength(0);

  page.once('dialog', (dialog) => void dialog.accept());
  await chooseAction(page, 'owner@example.com', 'Remove seat');
  await expect(page.getByText('The seat was removed from owner@example.com.')).toBeFocused();
  await expect(page.getByText('You have no seat in this organization.')).toBeVisible();
  await expect(row.getByRole('button', { name: 'Assign seat to owner@example.com' })).toBeVisible();
  expect(state.members.find((member) => member.membershipId === ownerMembershipId)?.productSeatAssigned).toBe(false);
  expect(mutationRequests).toHaveLength(1);
});

test('prevents organization switching while a mutation is pending', async ({ page }) => {
  const mutationRequests: Request[] = [];
  const state = await installOrganizationApi(page, mutationRequests);
  let releaseMutation = () => {};
  state.mutationGate = new Promise<void>((resolve) => {
    releaseMutation = resolve;
  });

  await page.goto('/organizations');
  await page.getByLabel('Invite by email').fill('pending@example.com');
  await page
    .getByRole('button', { name: 'Send invitation', exact: true })
    .click({ noWaitAfter: true });

  await expect(page.getByLabel('Organization', { exact: true })).toBeDisabled();
  releaseMutation();
  await expect(page.getByText('Invitation sent to pending@example.com.')).toBeVisible();
  await expect(page.getByLabel('Organization', { exact: true })).toBeEnabled();
});

test('replaces an authentication retry with one authoritative organization load', async ({
  page
}) => {
  const mutationRequests: Request[] = [];
  const state = await installOrganizationApi(page, mutationRequests);
  state.rejectReads = true;

  await page.goto('/organizations');
  await expect(page.getByRole('heading', { name: 'Sign in to Styrhous' })).toBeVisible();

  state.rejectReads = false;
  let releaseReads = () => {};
  state.readGate = new Promise<void>((resolve) => {
    releaseReads = resolve;
  });
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));

  await expect(page.getByRole('heading', { name: 'Loading organizations' })).toBeVisible();
  await expect(page.getByText('Loading memberships and seats.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
  releaseReads();
  await expect(page.getByLabel('Organization', { exact: true })).toHaveValue(organizationId);
});

test('explains the trial before creating a first organization', async ({ page }) => {
  await page.route('**/api/organizations', async (route) => {
    await route.fulfill({ json: { reasonCode: 'organizations_listed', organizations: [] } });
  });

  await page.goto('/organizations');

  await expect(page.getByRole('heading', { name: 'Create your first organization' })).toBeVisible();
  const trialDisclosure = page.getByText(
    "If you haven't had a trial yet, your new organization starts a 30-day trial with up to 5 seats."
  );
  await expect(trialDisclosure).toBeVisible();
  await expect(page.getByLabel('Organization name')).toHaveAttribute(
    'aria-describedby',
    'organization-trial-help'
  );
  await expect(page.getByRole('form', { name: 'New organization' })).toHaveAttribute(
    'aria-describedby',
    'organization-trial-help'
  );
  await expect(trialDisclosure).toHaveAttribute('id', 'organization-trial-help');
});

test('counts assigned seats alone without an active plan', async ({ page }) => {
  const state = await installOrganizationApi(page);
  state.organizations[0].seatCapacity = null;

  await page.goto('/organizations');
  await expect(tile(page, 'Seats assigned')).toHaveText('1');
});

test('creates an organization, reports its trial, and switches workspaces', async ({ page }) => {
  const mutationRequests: Request[] = [];
  await installOrganizationApi(page, mutationRequests);

  await page.goto('/organizations');
  await page.getByRole('button', { name: 'New organization' }).click();
  await page.getByLabel('Organization name').fill('Release Engineering');
  await page.getByRole('button', { name: 'Create organization' }).click();

  const trialStatus = page.getByText(
    'Release Engineering is ready. Its 30-day trial with 5 seats has started.'
  );
  await expect(trialStatus).toBeVisible();
  await expect(trialStatus).toBeFocused();
  await expect(page.getByLabel('Organization', { exact: true })).toHaveValue(createdOrganizationId);
  await expect(memberRow(page, 'owner@example.com')).toBeVisible();

  await page.getByLabel('Organization', { exact: true }).selectOption(organizationId);
  await expect(memberRow(page, 'member@example.com')).toBeVisible();
  await page.getByLabel('Organization', { exact: true }).selectOption(createdOrganizationId);
  await expect(memberRow(page, 'member@example.com')).toHaveCount(0);

  expect(mutationRequests).toHaveLength(1);
});

test('confirms and applies invitation and member removal actions', async ({ page }) => {
  const mutationRequests: Request[] = [];
  await installOrganizationApi(page, mutationRequests);

  await page.goto('/organizations');
  page.once('dialog', (dialog) => void dialog.dismiss());
  await chooseAction(page, 'member@example.com', 'Remove member');
  await expect(memberRow(page, 'member@example.com')).toBeVisible();
  expect(mutationRequests).toHaveLength(0);

  await page.getByRole('button', { name: 'Resend invitation to invitee@example.com' }).click();
  await expect(
    page.getByText('A fresh invitation was sent to invitee@example.com.')
  ).toBeVisible();
  await expect(invitationRow(page, 'invitee@example.com')).toContainText('Sent 4 Sep 2026');

  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Cancel invitation to invitee@example.com' }).click();
  await expect(
    page.getByText('The invitation for invitee@example.com was cancelled.')
  ).toBeVisible();
  await expect(invitationRow(page, 'invitee@example.com')).toHaveCount(0);

  page.once('dialog', (dialog) => void dialog.accept());
  await chooseAction(page, 'member@example.com', 'Remove member');
  await expect(page.getByText('member@example.com was removed.')).toBeFocused();
  await expect(memberRow(page, 'member@example.com')).toHaveCount(0);

  expect(mutationRequests).toHaveLength(3);
});

test("transfers ownership and refreshes the current user's capabilities", async ({ page }) => {
  const mutationRequests: Request[] = [];
  await installOrganizationApi(page, mutationRequests);

  await page.goto('/organizations');
  page.once('dialog', (dialog) => void dialog.accept());
  await chooseAction(page, 'member@example.com', 'Make owner');

  await expect(page.getByText('member@example.com is now the organization owner.')).toBeFocused();
  await expect(tile(page, 'Your role')).toHaveText('Admin');
  expect(await actionLabels(page, 'owner@example.com')).toEqual([
    'Remove seat',
    'Leave Northstar Platform'
  ]);
  expect(mutationRequests).toHaveLength(1);
});

test('reports an undelivered invitation email and lets the admin resend it', async ({ page }) => {
  const mutationRequests: Request[] = [];
  const state = await installOrganizationApi(page, mutationRequests);
  state.invitationEmailFails = true;

  await page.goto('/organizations');
  await page.getByLabel('Invite by email').fill('unreachable@example.com');
  await page.getByRole('button', { name: 'Send invitation', exact: true }).click();

  const status = page.getByRole('status').filter({ hasText: 'unreachable@example.com' });
  await expect(status).toHaveText(
    'The invitation for unreachable@example.com was created, but the email could not be sent. Use Resend to try again.'
  );
  await expect(status).toHaveClass(/notice/);
  await expect(invitationRow(page, 'unreachable@example.com')).toContainText('Email not sent');

  const resend = () =>
    page.getByRole('button', { name: 'Resend invitation to unreachable@example.com' }).click();
  await resend();
  const failedResend = page
    .getByRole('status')
    .filter({ hasText: 'The invitation email to unreachable@example.com could not be sent.' });
  await expect(failedResend).toHaveText(
    'The invitation email to unreachable@example.com could not be sent. Try Resend again later.'
  );
  await expect(failedResend).toHaveClass(/notice/);
  await expect(invitationRow(page, 'unreachable@example.com')).toContainText('Email not sent');

  state.invitationEmailFails = false;
  await resend();
  await expect(
    page.getByText('A fresh invitation was sent to unreachable@example.com.')
  ).toBeVisible();
  await expect(invitationRow(page, 'unreachable@example.com')).not.toContainText('Email not sent');
});

test('associates a general invitation API error with its form', async ({ page }) => {
  const mutationRequests: Request[] = [];
  const state = await installOrganizationApi(page, mutationRequests);
  state.rejectReasonCode = 'seat_capacity_reached';

  await page.goto('/organizations');
  const email = page.getByLabel('Invite by email');
  await email.fill('blocked@example.com');
  await page.getByRole('button', { name: 'Send invitation', exact: true }).click();

  await expect(page.getByRole('alert')).toHaveText(
    'All available organization seats are assigned or reserved.'
  );
  await expect(email).not.toHaveAttribute('aria-invalid', 'true');
  await expect(
    page.getByRole('form', { name: 'Invite a member' })
  ).toHaveAttribute('aria-describedby', 'organization-action-error');
});

test('marks and clears an invitation email validation error', async ({ page }) => {
  const mutationRequests: Request[] = [];
  const state = await installOrganizationApi(page, mutationRequests);
  state.validationErrors = { email: ['A valid email address is required.'] };

  await page.goto('/organizations');
  const email = page.getByLabel('Invite by email');
  await email.fill('invalid@example.com');
  await page.getByRole('button', { name: 'Send invitation', exact: true }).click();

  await expect(page.getByRole('alert')).toHaveText('A valid email address is required.');
  await expect(email).toHaveAttribute('aria-invalid', 'true');
  await expect(email).toHaveAttribute('aria-describedby', 'organization-action-error');

  await email.fill('corrected@example.com');
  await expect(email).not.toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('clears field error context when switching organizations', async ({ page }) => {
  const mutationRequests: Request[] = [];
  const state = await installOrganizationApi(page, mutationRequests);

  await page.goto('/organizations');
  await page.getByRole('button', { name: 'New organization' }).click();
  await page.getByLabel('Organization name').fill('Release Engineering');
  await page.getByRole('button', { name: 'Create organization' }).click();

  state.validationErrors = { email: ['A valid email address is required.'] };
  await page.getByLabel('Invite by email').fill('invalid@example.com');
  await page.getByRole('button', { name: 'Send invitation', exact: true }).click();
  await expect(page.getByLabel('Invite by email')).toHaveAttribute('aria-invalid', 'true');

  await page.getByLabel('Organization', { exact: true }).selectOption(organizationId);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByLabel('Invite by email')).not.toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByLabel('Invite by email')).not.toHaveAttribute(
    'aria-describedby',
    'organization-action-error'
  );
});

test('keeps the role when the backend rejects the change', async ({ page }) => {
  const mutationRequests: Request[] = [];
  const state = await installOrganizationApi(page, mutationRequests);
  state.rejectReasonCode = 'organization_members_changed';

  await page.goto('/organizations');
  await chooseAction(page, 'member@example.com', 'Make admin');

  await expect(page.getByRole('alert')).toHaveText(
    'The roster changed while you were editing it. Review it and try again.'
  );
  await expect(memberRow(page, 'member@example.com').getByRole('cell').nth(1)).toHaveText('Member');
});

test('keeps the seat unassigned when the backend rejects the change', async ({ page }) => {
  const mutationRequests: Request[] = [];
  const state = await installOrganizationApi(page, mutationRequests);
  state.rejectReasonCode = 'seat_capacity_reached';

  await page.goto('/organizations');
  const assign = page.getByRole('button', { name: 'Assign seat to member@example.com' });
  await assign.click();

  await expect(page.getByRole('alert')).toHaveText(
    'All available organization seats are assigned or reserved.'
  );
  await expect(assign).toBeEnabled();
  expect(
    state.members.find((member) => member.membershipId === memberMembershipId)
      ?.productSeatAssigned
  ).toBe(false);
});
