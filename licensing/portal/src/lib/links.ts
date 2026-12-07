export const siteOrigin = 'https://styrhous.app';
export const repositoryUrl = 'https://github.com/zlepper/styrhous';
export const latestReleaseUrl = `${repositoryUrl}/releases/latest`;
export const contactEmail = 'styrhous@zlepper.dk';

export type NavigationLink = Readonly<{ label: string; href: string }>;

export const siteNavigation: readonly NavigationLink[] = [
  { label: 'Features', href: '/#features' },
  { label: 'Pricing', href: '/pricing' },
  { label: 'Download', href: '/#download' }
];

export const legalNavigation = [
  { label: 'Terms of service', shortLabel: 'Terms', href: '/terms' },
  { label: 'Privacy policy', shortLabel: 'Privacy', href: '/privacy' },
  { label: 'Source license', shortLabel: 'License', href: '/license' },
  {
    label: 'Third-party notices',
    shortLabel: 'Third-party notices',
    href: '/third-party-notices'
  }
] as const;
