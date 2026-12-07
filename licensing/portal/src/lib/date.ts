const dayMs = 24 * 60 * 60 * 1000;
const minuteMs = 60 * 1000;

const dateParts = new Intl.DateTimeFormat('en-US', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'UTC'
});

function partsOf(value: string) {
  const parts = Object.fromEntries(
    dateParts.formatToParts(new Date(value)).map(({ type, value }) => [type, value])
  );
  return { date: `${parts.day} ${parts.month} ${parts.year}`, time: `${parts.hour}:${parts.minute}` };
}

/** A UTC calendar date, such as "3 Mar 2027". */
export function formatUtcDate(value: string): string {
  return partsOf(value).date;
}

/** A UTC date and time, such as "3 Mar 2027, 14:05 UTC". */
export function formatUtcDateTime(value: string): string {
  const { date, time } = partsOf(value);
  return `${date}, ${time} UTC`;
}

/** Whole days until an instant, counting a started day as one; zero once it has passed. */
export function daysUntil(value: string, now = Date.now()): number {
  return Math.max(0, Math.ceil((Date.parse(value) - now) / dayMs));
}

/** How long until something expires, such as "Expires in 5 days". */
export function formatExpiry(value: string, now = Date.now()): string {
  if (Date.parse(value) <= now) return 'Expired';
  const days = daysUntil(value, now);
  return days === 1 ? 'Expires within a day' : `Expires in ${days} days`;
}

/** How long ago a recent event happened, such as "3 minutes ago". */
export function formatMinutesAgo(value: string, now = Date.now()): string {
  const minutes = Math.floor((now - Date.parse(value)) / minuteMs);
  if (minutes < 1) return 'Just now';
  return minutes === 1 ? '1 minute ago' : `${minutes} minutes ago`;
}
