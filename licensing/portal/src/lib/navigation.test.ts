import { describe, expect, it } from 'vitest';
import { isCurrentPortalRoute, portalNavigation, signInDestination } from './navigation';

describe('portal navigation', () => {
  it('keeps the portal sections in a stable, unique order', () => {
    expect(portalNavigation.map((item) => item.label)).toEqual([
      'Billing',
      'Organizations',
      'Devices'
    ]);
    expect(new Set(portalNavigation.map((item) => item.href)).size).toBe(portalNavigation.length);
  });

  it.each([
    ['/organizations', '/organizations', true],
    ['/devices/authorize', '/devices', true],
    ['/devices-old', '/devices', false],
    ['/devices', '/organizations', false]
  ] as const)('matches %s against %s', (pathname, href, expected) => {
    expect(isCurrentPortalRoute(pathname, href)).toBe(expected);
  });
});

describe('sign-in destination', () => {
  it.each([
    [null, '/billing'],
    ['/organizations?tab=seats#top', '/organizations?tab=seats#top'],
    ['organizations', '/billing'],
    ['https://evil.example/', '/billing'],
    ['//evil.example', '/billing'],
    ['/\\evil.example', '/billing'],
    ['/\t/evil.example', '/billing']
  ])('resolves %j to %s', (returnUrl, expected) => {
    expect(signInDestination(returnUrl, 'https://styrhous.app')).toBe(expected);
  });
});
