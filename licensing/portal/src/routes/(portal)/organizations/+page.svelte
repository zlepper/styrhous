<script lang="ts">
  import { onMount, tick } from 'svelte';
  import {
    createPortalApi,
    PortalApiError,
    PortalAuthenticationRequiredError,
    portalErrorMessage,
    type OrganizationInvitation,
    type OrganizationMember,
    type OrganizationRole,
    type OrganizationSummary
  } from '#lib/api.js';
  import ActionMenu from '#lib/components/ActionMenu.svelte';
  import PageHeading from '#lib/components/PageHeading.svelte';
  import SelectControl from '#lib/components/SelectControl.svelte';
  import SignInCard, { type SignInContext } from '#lib/components/SignInCard.svelte';
  import StatePanel from '#lib/components/StatePanel.svelte';
  import StatusPill from '#lib/components/StatusPill.svelte';
  import { formatExpiry, formatUtcDate } from '#lib/date.js';

  const api = createPortalApi();

  function canManageOrganization(role: OrganizationRole | undefined) {
    return role === 'owner' || role === 'admin';
  }

  let organizations = $state<readonly OrganizationSummary[]>([]);
  let selectedOrganizationId = $state('');
  let members = $state<readonly OrganizationMember[]>([]);
  let invitations = $state<readonly OrganizationInvitation[]>([]);
  let loadingOrganizations = $state(true);
  let loadingWorkspace = $state(false);
  let signIn = $state<SignInContext | null>(null);
  let pageError = $state<string | null>(null);
  let actionError = $state<string | null>(null);
  let actionStatus = $state<string | null>(null);
  let actionStatusTone = $state<'success' | 'notice'>('success');
  let failedAction = $state<string | null>(null);
  let invalidField = $state<'organization-name' | 'invitation-email' | null>(null);
  let busyAction = $state<string | null>(null);
  let organizationName = $state('');
  let invitationEmail = $state('');
  let invitationRole = $state<Exclude<OrganizationRole, 'owner'>>('member');
  let invitationProductSeat = $state(true);
  let actionStatusElement = $state<HTMLParagraphElement | null>(null);
  let workspaceLoad = 0;

  let selectedOrganization = $derived(
    organizations.find((organization) => organization.organizationId === selectedOrganizationId)
  );
  let canManageOrganizationAccess = $derived(
    canManageOrganization(selectedOrganization?.role)
  );
  let isOwner = $derived(selectedOrganization?.role === 'owner');
  let assignedSeatCount = $derived(members.filter((member) => member.productSeatAssigned).length);
  let hasNoOrganizations = $derived(!loadingOrganizations && !pageError && organizations.length === 0);
  let creationOpen = $state(false);

  onMount(() => {
    void loadOrganizations();
  });

  async function loadOrganizations(preferredOrganizationId?: string) {
    const load = ++workspaceLoad;
    loadingOrganizations = true;
    signIn = null;
    pageError = null;
    try {
      const loaded = await api.listOrganizations();
      if (load !== workspaceLoad) return;

      organizations = loaded;
      selectedOrganizationId =
        preferredOrganizationId && loaded.some((item) => item.organizationId === preferredOrganizationId)
          ? preferredOrganizationId
          : loaded.some((item) => item.organizationId === selectedOrganizationId)
            ? selectedOrganizationId
            : (loaded[0]?.organizationId ?? '');
      if (selectedOrganizationId) {
        await loadOrganizationWorkspace(selectedOrganizationId, load);
      } else {
        members = [];
        invitations = [];
      }
    } catch (error) {
      if (load === workspaceLoad) setPageError(error);
    } finally {
      if (load === workspaceLoad) loadingOrganizations = false;
    }
  }

  async function loadOrganizationWorkspace(organizationId: string, parentLoad?: number) {
    const load = parentLoad ?? ++workspaceLoad;
    loadingWorkspace = true;
    pageError = null;
    const organization = organizations.find((item) => item.organizationId === organizationId);
    try {
      const loadedMembers = await api.listMembers(organizationId);
      const loadedInvitations = canManageOrganization(organization?.role)
        ? await api.listInvitations(organizationId)
        : [];
      if (load !== workspaceLoad) return;

      members = loadedMembers;
      invitations = loadedInvitations;
    } catch (error) {
      if (load === workspaceLoad) setPageError(error);
    } finally {
      if (load === workspaceLoad) loadingWorkspace = false;
    }
  }

  function setPageError(error: unknown) {
    if (error instanceof PortalAuthenticationRequiredError) signIn = 'default';
    pageError = portalErrorMessage(error);
    members = [];
    invitations = [];
  }

  async function selectOrganization() {
    actionError = null;
    actionStatus = null;
    actionStatusTone = 'success';
    failedAction = null;
    invalidField = null;
    if (selectedOrganizationId) await loadOrganizationWorkspace(selectedOrganizationId);
  }

  async function createOrganization(event: SubmitEvent) {
    event.preventDefault();
    const name = organizationName.trim();
    if (!name) return;

    await runAction('create-organization', async () => {
      const created = await api.createOrganization(name);
      organizationName = '';
      creationOpen = false;
      await loadOrganizations(created.organizationId);
      actionStatus = created.trialStarted
        ? `${name} is ready. Its 30-day trial with 5 seats has started.`
        : `${name} is ready.`;
    });
  }

  async function changeRole(member: OrganizationMember, role: Exclude<OrganizationRole, 'owner'>) {
    if (!selectedOrganization || member.role === role) return;
    const organizationId = selectedOrganization.organizationId;

    await runAction(`role-${member.membershipId}`, async () => {
      await api.changeMemberRole(organizationId, member.membershipId, role);
      await loadOrganizationWorkspace(organizationId);
      actionStatus = `${member.email} is now ${role}.`;
    });
  }

  async function changeProductSeat(member: OrganizationMember, assigned: boolean) {
    if (!selectedOrganization || member.productSeatAssigned === assigned) return;
    if (
      !assigned &&
      !window.confirm(
        `Remove the seat from ${member.email}? They will remain a member, but their devices will lose licensed access.`
      )
    ) {
      return;
    }

    const organizationId = selectedOrganization.organizationId;
    await runAction(`seat-${member.membershipId}`, async () => {
      await api.changeMemberSeat(organizationId, member.membershipId, assigned);
      await loadOrganizations(organizationId);
      actionStatus = assigned
        ? `A seat was assigned to ${member.email}.`
        : `The seat was removed from ${member.email}.`;
    });
  }

  async function transferOwnership(member: OrganizationMember) {
    if (!selectedOrganization) return;
    const organizationId = selectedOrganization.organizationId;
    const name = selectedOrganization.name;
    if (!window.confirm(`Transfer ownership of ${name} to ${member.email}?`)) {
      return;
    }

    await runAction(`transfer-${member.membershipId}`, async () => {
      await api.transferOwnership(organizationId, member.membershipId);
      await loadOrganizations(organizationId);
      actionStatus = `${member.email} is now the organization owner.`;
    });
  }

  async function removeMember(member: OrganizationMember) {
    if (!selectedOrganization) return;
    const organizationId = selectedOrganization.organizationId;
    const name = selectedOrganization.name;
    const leaving = isCurrentUser(member);
    const prompt = leaving
      ? `Leave ${name}? Your membership and saved devices will be removed.`
      : `Remove ${member.email}? Their membership and saved devices will be removed.`;
    if (!window.confirm(prompt)) return;

    await runAction(`remove-${member.membershipId}`, async () => {
      await api.removeMember(organizationId, member.membershipId);
      await loadOrganizations(organizationId);
      actionStatus = leaving
        ? `You left ${name}.`
        : `${member.email} was removed.`;
    });
  }

  async function createInvitation(event: SubmitEvent) {
    event.preventDefault();
    if (!selectedOrganization) return;
    const organizationId = selectedOrganization.organizationId;
    const email = invitationEmail.trim();
    if (!email) return;

    await runAction('create-invitation', async () => {
      const delivery = await api.createInvitation(
        organizationId,
        email,
        invitationRole,
        invitationProductSeat
      );
      invitationEmail = '';
      invitationProductSeat = true;
      await loadOrganizationWorkspace(organizationId);
      reportInvitationDelivery(
        delivery.emailDelivered,
        `Invitation sent to ${email}.`,
        `The invitation for ${email} was created, but the email could not be sent. Use Resend to try again.`
      );
    });
  }

  async function resendInvitation(invitation: OrganizationInvitation) {
    if (!selectedOrganization) return;
    const organizationId = selectedOrganization.organizationId;
    await runAction(`resend-${invitation.invitationId}`, async () => {
      const delivery = await api.resendInvitation(organizationId, invitation.invitationId);
      await loadOrganizationWorkspace(organizationId);
      reportInvitationDelivery(
        delivery.emailDelivered,
        `A fresh invitation was sent to ${invitation.email}.`,
        `The invitation email to ${invitation.email} could not be sent. Try Resend again later.`
      );
    });
  }

  function reportInvitationDelivery(delivered: boolean, sent: string, notSent: string) {
    actionStatus = delivered ? sent : notSent;
    actionStatusTone = delivered ? 'success' : 'notice';
  }

  async function cancelInvitation(invitation: OrganizationInvitation) {
    if (!selectedOrganization) return;
    const organizationId = selectedOrganization.organizationId;
    if (!window.confirm(`Cancel the invitation for ${invitation.email}?`)) return;

    await runAction(`cancel-${invitation.invitationId}`, async () => {
      await api.cancelInvitation(organizationId, invitation.invitationId);
      await loadOrganizationWorkspace(organizationId);
      actionStatus = `The invitation for ${invitation.email} was cancelled.`;
    });
  }

  async function runAction(key: string, action: () => Promise<void>) {
    if (busyAction) return;
    busyAction = key;
    actionError = null;
    actionStatus = null;
    failedAction = null;
    invalidField = null;
    try {
      await action();
      if (actionStatus) {
        await tick();
        actionStatusElement?.focus();
      }
    } catch (error) {
      if (error instanceof PortalAuthenticationRequiredError) {
        signIn = 'expired';
      } else {
        actionError = portalErrorMessage(error);
        failedAction = key;
        invalidField = validationFieldFor(key, error);
      }
    } finally {
      busyAction = null;
    }
  }

  function titleCase(value: string) {
    return value.charAt(0).toUpperCase() + value.slice(1);
  }

  function canRemoveMember(member: OrganizationMember) {
    if (!selectedOrganization || member.role === 'owner') return false;
    if (isCurrentUser(member)) return true;
    if (selectedOrganization.role === 'owner') return true;
    return selectedOrganization.role === 'admin' && member.role === 'member';
  }

  function isCurrentUser(member: OrganizationMember) {
    return member.membershipId === selectedOrganization?.membershipId;
  }

  function hasActions(member: OrganizationMember) {
    return (
      (isOwner && member.role !== 'owner') ||
      (canManageOrganizationAccess && member.productSeatAssigned) ||
      canRemoveMember(member)
    );
  }

  function validationFieldFor(
    action: string,
    error: unknown
  ): 'organization-name' | 'invitation-email' | null {
    if (!(error instanceof PortalApiError)) return null;
    if (action === 'create-organization' && error.validationErrors.name?.length) {
      return 'organization-name';
    }
    if (action === 'create-invitation' && error.validationErrors.email?.length) {
      return 'invitation-email';
    }
    return null;
  }

  function clearFieldError(field: 'organization-name' | 'invitation-email') {
    if (invalidField !== field) return;
    invalidField = null;
    failedAction = null;
    actionError = null;
  }

  function organizationCreationDescription() {
    const descriptions: string[] = [];
    if (hasNoOrganizations) {
      descriptions.push('organization-trial-help');
    }
    if (failedAction === 'create-organization') {
      descriptions.push('organization-action-error');
    }
    return descriptions.length > 0 ? descriptions.join(' ') : undefined;
  }
</script>

<svelte:head>
  <title>Organizations · Styrhous</title>
</svelte:head>

{#if signIn}
  <SignInCard context={signIn} onretry={() => void loadOrganizations()} />
{:else}
  <PageHeading title="Organizations" description="Share seats with your team.">
    {#if organizations.length > 0}
      <div class="switcher">
        <label for="organization-switcher">Organization</label>
        <SelectControl>
          <select
            id="organization-switcher"
            bind:value={selectedOrganizationId}
            onchange={() => void selectOrganization()}
            disabled={loadingOrganizations || busyAction !== null}
          >
            {#each organizations as organization (organization.organizationId)}
              <option value={organization.organizationId}>{organization.name}</option>
            {/each}
          </select>
        </SelectControl>
      </div>
      <button
        class="button"
        type="button"
        aria-expanded={creationOpen}
        aria-controls="organization-creation"
        onclick={() => (creationOpen = !creationOpen)}
      >
        New organization
      </button>
    {/if}
  </PageHeading>

  <div class="messages" aria-live="polite">
    {#if actionStatus}
      <p bind:this={actionStatusElement} class={['message', actionStatusTone]} role="status" tabindex="-1">
        {actionStatus}
      </p>
    {/if}
    {#if actionError}
      <p id="organization-action-error" class="message error" role="alert">{actionError}</p>
    {/if}
  </div>

  <div id="organization-creation" class="creation">
    {#if hasNoOrganizations || creationOpen}
      <form
        class="panel creation-form"
        aria-label="New organization"
        aria-describedby={organizationCreationDescription()}
        onsubmit={createOrganization}
      >
        {#if hasNoOrganizations}
          <h2>Create your first organization</h2>
          <p id="organization-trial-help">
            If you haven't had a trial yet, your new organization starts a 30-day trial with up to 5
            seats.
          </p>
        {/if}
        <div class="form-row">
          <div class="field grow">
            <label for="organization-name">Organization name</label>
            <input
              id="organization-name"
              name="organizationName"
              bind:value={organizationName}
              maxlength="120"
              placeholder="Platform team"
              autocomplete="organization"
              aria-invalid={invalidField === 'organization-name' ? 'true' : undefined}
              aria-describedby={organizationCreationDescription()}
              oninput={() => clearFieldError('organization-name')}
              required
            />
          </div>
          <button class="button primary" type="submit" disabled={busyAction !== null}>
            {busyAction === 'create-organization' ? 'Creating…' : 'Create organization'}
          </button>
        </div>
      </form>
    {/if}
  </div>

  {#if loadingOrganizations}
    <StatePanel busy heading="Loading organizations" message="Loading memberships and seats." />
  {:else if pageError}
    <StatePanel tone="error" heading="Organizations could not be loaded" message={pageError}>
      <button class="button" type="button" onclick={() => void loadOrganizations()}>Try again</button>
    </StatePanel>
  {:else if selectedOrganization}
    <dl class="tiles">
      <div class="panel"><dt class="caption">Your role</dt><dd>{titleCase(selectedOrganization.role)}</dd></div>
      <div class="panel">
        <dt class="caption">Seats assigned</dt>
        <dd>
          {selectedOrganization.seatCapacity === null
            ? assignedSeatCount
            : `${assignedSeatCount} of ${selectedOrganization.seatCapacity}`}
        </dd>
      </div>
      <div class="panel"><dt class="caption">Members</dt><dd>{members.length}</dd></div>
    </dl>

    {#if !selectedOrganization.productSeatAssigned}
      <p class="message notice">You have no seat in this organization.</p>
    {/if}

    <section class="panel" aria-labelledby="members-heading" aria-busy={loadingWorkspace}>
      <div class="members-heading">
        <h2 id="members-heading">Members</h2>
        {#if canManageOrganizationAccess}
          <form
            class="form-row"
            aria-label="Invite a member"
            aria-describedby={failedAction === 'create-invitation'
              ? 'organization-action-error'
              : undefined}
            onsubmit={createInvitation}
          >
            <div class="field grow">
              <label for="invitation-email">Invite by email</label>
              <input
                id="invitation-email"
                name="email"
                type="email"
                bind:value={invitationEmail}
                autocomplete="off"
                placeholder="name@company.com"
                aria-invalid={invalidField === 'invitation-email' ? 'true' : undefined}
                aria-describedby={invalidField === 'invitation-email'
                  ? 'organization-action-error'
                  : undefined}
                oninput={() => clearFieldError('invitation-email')}
                required
              />
            </div>
            <div class="field role-field">
              <label for="invitation-role">Role</label>
              <SelectControl>
                <select id="invitation-role" bind:value={invitationRole}>
                  <option value="member">Member</option>
                  <option value="admin">Admin</option>
                </select>
              </SelectControl>
            </div>
            <label class="seat-choice">
              <input type="checkbox" bind:checked={invitationProductSeat} />Include a seat
            </label>
            <button class="button primary" type="submit" disabled={busyAction !== null}>
              {busyAction === 'create-invitation' ? 'Sending…' : 'Send invitation'}
            </button>
          </form>
        {/if}
      </div>

      {#if loadingWorkspace}
        <p class="muted loading">Loading organization members…</p>
      {:else}
        <table aria-labelledby="members-heading">
          <thead>
            <tr>
              <th scope="col">Member</th>
              <th scope="col">Role</th>
              <th scope="col">Seat</th>
              <th scope="col"><span class="visually-hidden">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {#each members as member (member.membershipId)}
              {@render memberRow(member, selectedOrganization)}
            {/each}
          </tbody>
        </table>
      {/if}
    </section>

    {#if !loadingWorkspace && invitations.length > 0}
      <section class="panel" aria-labelledby="invitations-heading">
        <h2 id="invitations-heading" class="invitations-heading">Pending invitations</h2>
        <ul>
          {#each invitations as invitation (invitation.invitationId)}
            {@render invitationRow(invitation)}
          {/each}
        </ul>
      </section>
    {/if}
  {/if}
{/if}

{#snippet memberRow(member: OrganizationMember, organization: OrganizationSummary)}
  <tr>
    <td class="person">
      <strong>{member.email}{isCurrentUser(member) ? ' (you)' : ''}</strong>
      <span class="muted">
        Joined <time datetime={member.joinedAt}>{formatUtcDate(member.joinedAt)}</time>
      </span>
    </td>
    <td>{titleCase(member.role)}</td>
    <td>
      {#if member.productSeatAssigned}
        <span class="assigned">Assigned</span>
      {:else if canManageOrganizationAccess}
        <button
          class="button small"
          type="button"
          disabled={busyAction !== null}
          aria-label={`Assign seat to ${member.email}`}
          onclick={() => void changeProductSeat(member, true)}
        >
          {busyAction === `seat-${member.membershipId}` ? 'Assigning…' : 'Assign seat'}
        </button>
      {:else}
        <span class="muted">No seat</span>
      {/if}
    </td>
    <td class="row-actions">
      {#if hasActions(member)}
        <ActionMenu subject={member.email} disabled={busyAction !== null}>
          {#if isOwner && member.role !== 'owner'}
            {@const otherRole = member.role === 'admin' ? 'member' : 'admin'}
            <button class="menu-item" type="button" onclick={() => void changeRole(member, otherRole)}>
              Make {otherRole}
            </button>
            <button class="menu-item" type="button" onclick={() => void transferOwnership(member)}>
              Make owner
            </button>
          {/if}
          {#if canManageOrganizationAccess && member.productSeatAssigned}
            <button class="menu-item" type="button" onclick={() => void changeProductSeat(member, false)}>
              Remove seat
            </button>
          {/if}
          {#if canRemoveMember(member)}
            <button class="menu-item danger" type="button" onclick={() => void removeMember(member)}>
              {isCurrentUser(member) ? `Leave ${organization.name}` : 'Remove member'}
            </button>
          {/if}
        </ActionMenu>
      {/if}
    </td>
  </tr>
{/snippet}

{#snippet invitationRow(invitation: OrganizationInvitation)}
  <li>
    <div class="person">
      <strong>{invitation.email}</strong>
      <span class="muted">
        {titleCase(invitation.role)} · {invitation.assignProductSeat ? 'Seat included' : 'No seat'} ·
        Sent <time datetime={invitation.lastSentAt}>{formatUtcDate(invitation.lastSentAt)}</time> ·
        <time datetime={invitation.expiresAt}>{formatExpiry(invitation.expiresAt)}</time>
      </span>
    </div>
    <div class="invitation-actions">
      {#if !invitation.emailDelivered}<StatusPill tone="warning">Email not sent</StatusPill>{/if}
      <button
        class="button small"
        type="button"
        disabled={busyAction !== null}
        aria-label={`Resend invitation to ${invitation.email}`}
        onclick={() => void resendInvitation(invitation)}
      >
        {busyAction === `resend-${invitation.invitationId}` ? 'Sending…' : 'Resend'}
      </button>
      <button
        class="button small danger"
        type="button"
        disabled={busyAction !== null}
        aria-label={`Cancel invitation to ${invitation.email}`}
        onclick={() => void cancelInvitation(invitation)}
      >
        {busyAction === `cancel-${invitation.invitationId}` ? 'Cancelling…' : 'Cancel'}
      </button>
    </div>
  </li>
{/snippet}

<style>
  section {
    --inset: min(24px, var(--card-inset));
  }

  .switcher {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    color: var(--text-secondary);
    font-size: 14px;
  }

  .switcher select {
    max-width: 260px;
  }

  .creation:not(:has(*)) {
    display: none;
  }

  .creation-form {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 24px;
  }

  .creation-form p {
    color: var(--text-secondary);
    font-size: 15px;
  }

  .form-row {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 12px;
  }

  .grow {
    flex: 1 1 240px;
  }

  .role-field {
    flex: 0 1 140px;
  }

  .seat-choice {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 40px;
    color: var(--text-secondary);
    font-size: 14px;
  }

  .seat-choice input {
    margin: 0;
  }

  .tiles {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 16px;
  }

  /* The values line up even when a label wraps. */
  .tiles > div {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 20px 24px;
    border-radius: var(--radius-control);
  }

  .tiles dd {
    margin-top: 6px;
    font-size: 20px;
    font-weight: 600;
  }

  .members-heading {
    display: flex;
    flex-direction: column;
    gap: 20px;
    padding: 24px var(--inset);
    border-bottom: 1px solid var(--divider);
  }

  .loading {
    padding: 24px var(--inset);
  }

  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 14px;
  }

  th {
    padding: 12px 16px;
    border-bottom: 1px solid var(--divider);
    color: var(--text-muted);
    font-size: 12px;
    font-weight: 600;
    text-align: left;
  }

  td {
    height: 68px;
    padding: 8px 16px;
    border-bottom: 1px solid var(--divider-subtle);
  }

  tr:last-child td {
    border-bottom: 0;
  }

  :is(th, td):first-child {
    padding-left: var(--inset);
  }

  .person {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .person strong {
    display: block;
    font-weight: 500;
  }

  .person .muted {
    display: block;
    margin-top: 2px;
    font-size: 13px;
  }

  .assigned {
    padding: 3px 10px;
    border-radius: var(--radius-pill);
    background: var(--success-tint);
    color: var(--success-text);
    font-size: 13px;
    font-weight: 600;
  }

  .invitations-heading {
    padding: 24px var(--inset) 16px;
  }

  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 16px var(--inset);
    border-top: 1px solid var(--divider);
    font-size: 14px;
  }

  .invitation-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }

  @media (max-width: 639.98px) {
    .switcher {
      flex: 1 0 100%;
    }

    .switcher > :global(span) {
      flex: 1;
    }

    .switcher select {
      max-width: none;
    }

    .form-row .button {
      flex: 1 0 100%;
    }

    .role-field {
      flex: 1 1 120px;
    }

    .tiles {
      gap: 8px;
    }

    .tiles > div {
      padding: 14px 12px;
    }

    .tiles dd {
      font-size: 17px;
    }

    .tiles .caption {
      letter-spacing: 0.04em;
    }

    thead {
      position: absolute;
      clip-path: inset(50%);
    }

    tbody {
      display: block;
    }

    /* Each member: name and menu on the first line, role and seat on the second. */
    tr {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto;
      align-items: center;
      gap: 8px 12px;
      padding: 14px var(--inset);
    }

    tr + tr {
      border-top: 1px solid var(--divider-subtle);
    }

    td,
    td:first-child {
      height: auto;
      padding: 0;
      border: 0;
    }

    td.person {
      grid-column: 1 / 3;
    }

    td.row-actions {
      grid-area: 1 / 3;
      margin-right: -8px;
    }
  }
</style>
