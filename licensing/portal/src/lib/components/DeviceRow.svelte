<script lang="ts">
  import type { ActiveDevice } from '#lib/api.js';
  import { formatUtcDateTime } from '#lib/date.js';

  let {
    device,
    disabled = false,
    busy = false,
    onrevoke
  }: { device: ActiveDevice; disabled?: boolean; busy?: boolean; onrevoke: () => void } = $props();
</script>

<li>
  <div class="device">
    <h3>{device.displayName}</h3>
    <p>
      {device.platform} · {device.architecture} · Styrhous {device.styrhousVersion}
    </p>
    <p>
      Last seen <time datetime={device.lastSeenAt}>{formatUtcDateTime(device.lastSeenAt)}</time>
    </p>
  </div>
  <button
    class="button small danger"
    type="button"
    {disabled}
    aria-label={`Remove device ${device.displayName}`}
    onclick={onrevoke}
  >
    {busy ? 'Removing…' : 'Remove'}
  </button>
</li>

<style>
  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px 16px;
    padding-block: 16px;
  }

  li:first-child {
    padding-top: 0;
  }

  li:last-child {
    padding-bottom: 0;
  }

  li + :global(li) {
    border-top: 1px solid var(--divider);
  }

  .device {
    min-width: 0;
  }

  h3 {
    font-family: var(--font-body);
    font-size: 14px;
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  p {
    margin-top: 2px;
    color: var(--text-muted);
    font-size: 13px;
  }
</style>
