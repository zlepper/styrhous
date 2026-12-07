export type PortalNavigationItem = Readonly<{ label: string; href: `/${string}` }>;

export const portalHome = '/billing';

export const portalNavigation = [
  { label: 'Billing', href: portalHome },
  { label: 'Organizations', href: '/organizations' },
  { label: 'Devices', href: '/devices' }
] as const satisfies readonly PortalNavigationItem[];

export function isCurrentPortalRoute(pathname: string, href: PortalNavigationItem['href']): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Where to go after signing in: a path on this site, or the portal home. */
export function signInDestination(returnUrl: string | null, origin: string): string {
  if (!returnUrl?.startsWith('/') || !URL.canParse(returnUrl, origin)) return portalHome;
  const url = new URL(returnUrl, origin);
  return url.origin === origin ? `${url.pathname}${url.search}${url.hash}` : portalHome;
}
