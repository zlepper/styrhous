<script lang="ts">
  import BrandMark from '#lib/components/BrandMark.svelte';
  import { contactEmail, legalNavigation, repositoryUrl, siteNavigation } from '#lib/links.js';

  const groups = [
    { title: 'Product', links: [...siteNavigation, { label: 'Sign in', href: '/sign-in' }] },
    { title: 'Legal', links: legalNavigation },
    {
      title: 'Contact',
      links: [
        { label: contactEmail, href: `mailto:${contactEmail}` },
        { label: 'GitHub', href: repositoryUrl }
      ]
    }
  ];
</script>

<footer>
  <div class="container">
    <div class="columns">
      <div class="about">
        <div class="brand"><BrandMark size={24} /><span>Styrhous</span></div>
        <p>Kubernetes desktop app. Made in Denmark.</p>
      </div>
      <div class="groups">
        {#each groups as { title, links }}
          <nav aria-label={title}>
            <h2 class="caption">{title}</h2>
            {#each links as { label, href }}<a {href}>{label}</a>{/each}
          </nav>
        {/each}
      </div>
    </div>
    <p class="copyright">© 2026 Styrhous</p>
  </div>
</footer>

<style>
  footer {
    border-top: 1px solid var(--divider);
  }

  .columns {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 48px;
    padding-block: 64px 48px;
  }

  .about {
    max-width: 300px;
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    font-weight: 600;
  }

  .about p {
    margin-top: 14px;
    color: var(--text-muted);
    font-size: 14px;
    line-height: 1.6;
  }

  .groups {
    display: flex;
    flex-wrap: wrap;
    gap: 40px 64px;
    font-size: 14px;
  }

  nav {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 12px;
  }

  nav h2 {
    margin-bottom: 4px;
  }

  nav a {
    color: var(--text-muted);
  }

  nav a:hover {
    color: var(--text-primary);
  }

  .copyright {
    padding-bottom: 48px;
    color: var(--text-muted);
    font-size: 13px;
  }

  @media (pointer: coarse) {
    nav {
      gap: 0;
    }

    nav a {
      padding-block: 12px;
    }
  }
</style>
