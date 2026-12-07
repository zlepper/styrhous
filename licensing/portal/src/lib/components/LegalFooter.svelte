<script lang="ts">
  import { contactEmail, legalNavigation } from '#lib/links.js';
</script>

<footer class="container">
  <div>
    <span>© 2026 Styrhous</span>
    <nav aria-label="Legal">
      {#each legalNavigation as { shortLabel, href }}<a {href}>{shortLabel}</a>{/each}
      <a href={`mailto:${contactEmail}`}>Contact</a>
    </nav>
  </div>
</footer>

<style>
  div {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 12px 24px;
    padding-block: 24px;
    border-top: 1px solid var(--divider);
    color: var(--text-muted);
    font-size: 13px;
  }

  nav {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 24px;
  }

  a {
    color: var(--text-muted);
  }

  a:hover {
    color: var(--text-primary);
  }

  @media (max-width: 479.98px) {
    nav {
      column-gap: 16px;
    }
  }

  @media (pointer: coarse) {
    nav {
      row-gap: 0;
    }

    a {
      padding-block: 12px;
    }
  }
</style>
