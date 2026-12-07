# Styrhous website and licensing portal

A static SvelteKit site, served by the Worker in `../worker`. Every page is prerendered.

- `src/routes/(site)`: the public pages. They are rendered at build time and work without
  JavaScript. The legal pages render `legal/*.md` and `LICENSE.md` from the repository root.
- `src/routes/(portal)`: sign-in, billing, organizations, devices and account. These are empty
  shells that load their data in the browser.

```bash
npm ci
npm run dev   # pages only; run the Worker's dev server for the API
npm test
```

Run the commands from the repository Nix development shell so Playwright uses the pinned browser
bundle.

## App screenshots

The website shows the app's own snapshot images from `crates/styrhous/tests/snapshots/boards/`.
`src/lib/screenshots.ts` imports them, and the build writes resized AVIF, WebP and PNG versions.
Never commit a copy here: to show another screen, import another snapshot.

The snapshots are in Git LFS. `npm run screenshots` runs before `dev` and `build`, pulls the
imported files if the checkout only has LFS pointers, and fails the build if one is not an image.

## Styles

`src/styles/tokens.css` holds the Harbour colours, fonts and spacing; components read those
variables and never contain colour values. `scripts/design-oracles/web-fonts.sh` generates
`src/fonts` from the same sources as the app's fonts.

## Browser tests

`e2e/pages.spec.ts` opens every page at 360, 390, 768, 1280 and 1920 px, checks that nothing
overflows, and compares an image and an accessibility tree at 390, 768 and 1280 px. Add new pages
and states to its table. App screenshots are hidden in those images. The other specs test behaviour
at 390 and 1280 px.
