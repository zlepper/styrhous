<script lang="ts">
  import { page } from '$app/state';
  import { contactEmail, legalNavigation } from '#lib/links.js';
  import PageMeta from '#lib/site/PageMeta.svelte';

  let { data } = $props();
</script>

<PageMeta title={`${data.title} · Styrhous`} description={`${data.title} for Styrhous.`} />

<div class="container layout">
  <nav aria-label="Legal documents">
    <h2 class="caption">Legal</h2>
    <ul>
      {#each legalNavigation as { label, href }}
        <li>
          <a {href} aria-current={page.url.pathname === href ? 'page' : undefined}>{label}</a>
        </li>
      {/each}
    </ul>
  </nav>

  <article>
    {#if data.effectiveDate}<p class="effective">Effective {data.effectiveDate}</p>{/if}
    <h1>{data.title}</h1>
    <!-- Rendered at build time from the repository's own markdown. -->
    <div class="prose">{@html data.html}</div>
    <p class="questions">
      Questions? Write to <a href={`mailto:${contactEmail}`}>{contactEmail}</a>.
    </p>
  </article>
</div>

<style>
  .layout {
    display: grid;
    grid-template-columns: 220px minmax(0, 720px);
    gap: 40px 80px;
    align-items: start;
    padding-block: clamp(40px, 7vw, 80px) clamp(72px, 9vw, 120px);
  }

  nav {
    position: sticky;
    top: 24px;
  }

  nav ul {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-top: 16px;
  }

  nav a {
    display: block;
    padding: 10px 12px;
    border-radius: var(--radius-control);
    color: var(--text-secondary);
    font-size: 15px;
  }

  nav a:hover {
    color: var(--text-primary);
  }

  nav a[aria-current] {
    background: var(--control-fill);
    color: var(--text-primary);
    font-weight: 600;
  }

  @media (max-width: 959.98px) {
    .layout {
      grid-template-columns: minmax(0, 720px);
    }

    nav {
      position: static;
    }

    nav ul {
      flex-flow: row wrap;
      margin-inline: -12px;
    }
  }

  .effective {
    margin-bottom: 12px;
    color: var(--accent-text);
    font-size: 14px;
    font-weight: 600;
  }

  h1 {
    font-size: clamp(32px, 6vw, 44px);
    letter-spacing: -0.02em;
    line-height: 1.1;
  }

  .prose {
    color: var(--text-secondary);
    line-height: 1.75;
    overflow-wrap: break-word;
  }

  .prose :global(h2) {
    margin-top: clamp(40px, 6vw, 56px);
    color: var(--text-primary);
    font-size: 22px;
    letter-spacing: -0.01em;
  }

  .prose :global(h3) {
    margin-top: 32px;
    color: var(--text-primary);
    font-size: 18px;
  }

  .prose :global(:is(p, ul, ol, blockquote, .table-scroll)) {
    margin: 16px 0 0;
  }

  .prose :global(:is(ul, ol)) {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding-left: 22px;
    list-style: disc;
  }

  .prose :global(ol) {
    list-style: decimal;
  }

  .prose :global(li > p:first-child) {
    margin-top: 0;
  }

  .prose :global(strong) {
    color: var(--text-primary);
    font-weight: 600;
  }

  .prose :global(code) {
    padding: 2px 6px;
    border-radius: 4px;
    background: var(--code-surface);
    color: var(--text-primary);
    font-family: var(--font-mono);
    font-size: 14px;
    overflow-wrap: anywhere;
  }

  .prose :global(blockquote) {
    padding: 4px 20px 20px;
    border-radius: var(--radius-control);
    background: var(--surface-panel);
    font-size: 14px;
  }

  .prose :global(.table-scroll) {
    overflow-x: auto;
    border-radius: var(--radius-control);
    background: var(--surface-panel);
  }

  .prose :global(table) {
    width: 100%;
    min-width: 520px;
    border-collapse: collapse;
    font-size: 14px;
    line-height: 1.6;
  }

  .prose :global(:is(th, td)) {
    width: 50%;
    padding: 14px 16px;
    text-align: left;
    vertical-align: top;
  }

  .prose :global(th) {
    color: var(--text-muted);
    font-size: 12px;
  }

  .prose :global(tbody tr) {
    border-top: 1px solid var(--divider);
  }

  .questions {
    margin-top: 64px;
    padding-top: 24px;
    border-top: 1px solid var(--divider);
    color: var(--text-muted);
    font-size: 14px;
  }
</style>
