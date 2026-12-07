import adapter from '@sveltejs/adapter-static';
import { enhancedImages } from '@sveltejs/enhanced-img';
import { sveltekit } from '@sveltejs/kit/vite';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const repositoryRoot = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig({
  // Screenshots and legal documents are read from their place in the repository.
  server: { fs: { allow: [repositoryRoot] } },
  plugins: [
    enhancedImages(),
    sveltekit({
      csp: {
        mode: 'hash',
        directives: {
          'default-src': ['self'],
          'base-uri': ['self'],
          'connect-src': ['self'],
          'font-src': ['self'],
          'img-src': ['self', 'data:'],
          'object-src': ['none'],
          'script-src': ['self'],
          'style-src': ['self', 'unsafe-inline']
        }
      },
      // The Worker serves 404.html at any address, so its assets need absolute paths.
      paths: { relative: false },
      // Every page is prerendered; src/routes/(site)/404 becomes the hosting 404 page.
      adapter: adapter()
    })
  ]
});
