/** Public list prices per seat, in euro. Keep them equal to the Stripe prices in wrangler.jsonc. */
export const seatPrice = { monthly: 10, annual: 100 } as const;

export const annualSaving = 12 * seatPrice.monthly - seatPrice.annual;
