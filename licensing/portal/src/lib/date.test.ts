import { describe, expect, it } from 'vitest';
import { daysUntil, formatExpiry, formatMinutesAgo, formatUtcDate, formatUtcDateTime } from './date';

const now = Date.parse('2026-11-16T12:00:00Z');

describe('date formatting', () => {
  it('shows UTC dates and times regardless of the source offset', () => {
    expect(formatUtcDate('2026-09-01T23:15:00-02:00')).toBe('2 Sep 2026');
    expect(formatUtcDateTime('2026-09-01T12:15:00+02:00')).toBe('1 Sep 2026, 10:15 UTC');
    expect(formatUtcDateTime('2026-09-01T00:05:00Z')).toBe('1 Sep 2026, 00:05 UTC');
  });

  it('counts a started day as a whole day', () => {
    expect(daysUntil('2026-12-16T12:00:00Z', now)).toBe(30);
    expect(daysUntil('2026-11-17T13:00:00Z', now)).toBe(2);
    expect(daysUntil('2026-11-15T12:00:00Z', now)).toBe(0);
  });

  it('describes when something expires', () => {
    expect(formatExpiry('2026-11-21T12:00:00Z', now)).toBe('Expires in 5 days');
    expect(formatExpiry('2026-11-16T13:00:00Z', now)).toBe('Expires within a day');
    expect(formatExpiry('2026-11-16T12:00:00Z', now)).toBe('Expired');
  });

  it('describes recent events in minutes', () => {
    expect(formatMinutesAgo('2026-11-16T11:59:30Z', now)).toBe('Just now');
    expect(formatMinutesAgo('2026-11-16T12:00:05Z', now)).toBe('Just now');
    expect(formatMinutesAgo('2026-11-16T11:58:50Z', now)).toBe('1 minute ago');
    expect(formatMinutesAgo('2026-11-16T11:57:00Z', now)).toBe('3 minutes ago');
  });
});
