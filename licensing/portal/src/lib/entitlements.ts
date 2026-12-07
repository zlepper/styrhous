const reasonLabels: Readonly<Record<string, string>> = {
  active_trial: 'Active trial',
  trial_not_started: 'Trial not started',
  trial_expired: 'Trial ended',
  active_subscription: 'Active subscription',
  subscription_renewal_pending: 'Renewal pending',
  subscription_past_due: 'Payment overdue',
  subscription_cancels_at_period_end: 'Cancels at period end',
  subscription_not_started: 'Subscription not started',
  subscription_expired: 'Subscription ended',
  subscription_inactive: 'Subscription inactive',
  subscription_seat_capacity_exceeded: 'Seat above purchased capacity',
  product_seat_not_assigned: 'No seat assigned',
  no_valid_entitlement: 'No active plan'
};

export type Tone = 'neutral' | 'success' | 'warning' | 'info';

/** A short name for why a seat can or cannot use Styrhous. */
export function entitlementLabel(reasonCode: string): string {
  return reasonLabels[reasonCode] ?? reasonCode.replaceAll('_', ' ');
}

export function entitlementTone(entitlement: { reasonCode: string; isEligible: boolean }): Tone {
  if (entitlement.reasonCode === 'subscription_past_due') return 'warning';
  if (!entitlement.isEligible) return 'neutral';
  return entitlement.reasonCode === 'active_trial' ? 'info' : 'success';
}
