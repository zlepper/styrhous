<script lang="ts">
  import Icon, { type IconName } from '#lib/components/Icon.svelte';
  import { latestReleaseUrl } from '#lib/links.js';
  import { seatPrice } from '#lib/pricing.js';
  import { features, helmScreenshot, heroScreenshot } from '#lib/screenshots.js';
  import CheckList from '#lib/site/CheckList.svelte';
  import FeatureCard from '#lib/site/FeatureCard.svelte';
  import PageMeta from '#lib/site/PageMeta.svelte';
  import ScreenshotImage from '#lib/site/ScreenshotImage.svelte';
  import ScreenshotViewer from '#lib/site/ScreenshotViewer.svelte';

  let viewer: ScreenshotViewer;

  const alsoIncluded: readonly { icon: IconName; title: string; description: string }[] = [
    {
      icon: 'variables',
      title: 'Environment variables',
      description:
        'The final value of each variable, resolved from ConfigMaps, Secrets and references.'
    },
    {
      icon: 'ownership',
      title: 'Ownership',
      description: 'Deployment → ReplicaSet → pod → node, and back.'
    },
    {
      icon: 'wrench',
      title: 'Quick actions',
      description:
        'Scale, restart, run a CronJob, remove stuck finalizers. Limited to what your RBAC allows.'
    }
  ];

  const downloads = [
    { system: 'Linux', details: 'x86_64 and ARM64 · AppImage' },
    { system: 'macOS', details: 'Apple silicon and Intel' },
    { system: 'Windows', details: 'x64' }
  ];
</script>

<PageMeta
  title="Styrhous · Kubernetes in a desktop app"
  description="A Kubernetes desktop app for Linux, macOS and Windows. Reads your kubeconfig, installs nothing in the cluster, and can only do what your RBAC allows."
/>

<section class="container hero">
  <h1>Kubernetes in a desktop app.</h1>
  <p class="lede">
    Reads your kubeconfig. Installs nothing in the cluster. Can only do what your RBAC allows.
  </p>
  <div class="button-row centered">
    <a class="button primary large" href="#download">Download</a>
    <a class="button large" href="/pricing">Pricing</a>
  </div>
  <p class="muted">
    Free for personal use and companies under 250 people · Linux, macOS, Windows
  </p>
</section>

<section class="container product-shot" aria-label="Product screenshot">
  <div class="window">
    <div class="window-dots" aria-hidden="true"><span></span><span></span><span></span></div>
    <ScreenshotImage screenshot={heroScreenshot} sizes="(min-width: 1248px) 1178px, 100vw" eager />
  </div>
</section>

<section id="features" class="container features">
  <h2>What it does</h2>
  <div class="feature-grid">
    {#each features as feature, index (feature.title)}
      <FeatureCard {feature} onenlarge={() => void viewer.open(index)} />
    {/each}
  </div>
  <h3 class="caption">Also</h3>
  <div class="also-grid">
    {#each alsoIncluded as { icon, title, description }}
      <div>
        <div class="also-title"><Icon name={icon} size={24} stroke={1.75} /><h4>{title}</h4></div>
        <p>{description}</p>
      </div>
    {/each}
  </div>
</section>

<ScreenshotViewer bind:this={viewer} screenshots={features} />

<section class="band">
  <div class="container helm">
    <div class="helm-copy">
      <h2>Helm releases</h2>
      <p class="section-copy">Chart, status, values and notes for every revision.</p>
      <CheckList
        items={['Every revision', 'Values and notes per revision', 'Links to the resources it manages']}
      />
    </div>
    <div class="helm-shot">
      <ScreenshotImage screenshot={helmScreenshot} sizes="(min-width: 1000px) 660px, 100vw" />
    </div>
  </div>
</section>

<section id="download" class="band">
  <div class="container download">
    <h2>Download</h2>
    <p class="section-copy">Updates install automatically.</p>
    <div class="download-grid">
      {#each downloads as { system, details }}
        <div class="panel download-card">
          <h3>{system}</h3>
          <p>{details}</p>
          <a class="button" href={latestReleaseUrl}>Download for {system}</a>
        </div>
      {/each}
    </div>
    <div class="panel nix">
      <div>
        <h3>NixOS or Nix</h3>
        <p>Run from the flake, kubectl included.</p>
      </div>
      <code>nix run github:zlepper/styrhous</code>
    </div>
  </div>
</section>

<section class="container price">
  <h2>Price</h2>
  <p class="section-copy">
    Free for individuals, education, open source, and companies under 250 people and €10M revenue.
    Larger companies pay €{seatPrice.monthly} per seat per month.
  </p>
  <div class="button-row centered">
    <a class="button primary large" href="#download">Download</a>
    <a class="button large" href="/pricing">Pricing</a>
  </div>
</section>

<style>
  h2 {
    font-size: clamp(30px, 4.5vw, 40px);
    letter-spacing: -0.025em;
    line-height: 1.15;
  }

  .centered {
    justify-content: center;
  }

  .section-copy {
    margin-top: 20px;
    color: var(--text-secondary);
    font-size: 18px;
    line-height: 1.65;
  }

  .hero {
    padding-block: clamp(56px, 10vw, 120px) clamp(40px, 6vw, 72px);
    text-align: center;
  }

  h1 {
    max-width: 820px;
    margin-inline: auto;
    font-size: clamp(38px, 8vw, 64px);
    letter-spacing: -0.02em;
    line-height: 1.05;
  }

  .lede {
    max-width: 620px;
    margin: 28px auto 40px;
    color: var(--text-secondary);
    font-size: clamp(18px, 2.5vw, 20px);
    line-height: 1.6;
    text-wrap: pretty;
  }

  .hero .muted {
    margin-top: 20px;
  }

  .product-shot,
  .features {
    padding-bottom: var(--section-space);
  }

  .window {
    padding: clamp(6px, 1vw, 10px);
    border: 1px solid var(--divider);
    border-radius: var(--radius-panel);
    background: var(--surface-sunken);
    box-shadow: var(--shadow-raised);
  }

  .window :global(img) {
    border-radius: var(--radius-control);
  }

  .window-dots {
    display: flex;
    gap: 6px;
    padding: 6px 8px 12px;
  }

  .window-dots span {
    width: 10px;
    height: 10px;
    border-radius: var(--radius-pill);
    background: var(--divider);
  }

  #features,
  #download {
    scroll-margin-top: 24px;
  }

  .feature-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(320px, 100%), 1fr));
    gap: 56px 32px;
    margin-top: clamp(40px, 5vw, 64px);
  }

  .features > .caption {
    margin-top: clamp(64px, 7vw, 88px);
  }

  .also-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(280px, 100%), 1fr));
    gap: 40px 32px;
    margin-top: 24px;
  }

  .also-title {
    display: flex;
    align-items: center;
    gap: 12px;
    color: var(--accent-text);
  }

  h4 {
    margin: 0;
    color: var(--text-primary);
    font-family: var(--font-display);
    font-size: 17px;
    line-height: 1.3;
  }

  .also-grid p {
    margin-top: 10px;
    color: var(--text-secondary);
    line-height: 1.65;
  }

  .band {
    border-block: 1px solid var(--divider);
    background: var(--surface-sunken);
  }

  .band + .band {
    border-top: 0;
  }

  .band > .container {
    padding-block: clamp(72px, 9vw, 120px);
  }

  .helm {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 48px 72px;
  }

  .helm h2 {
    font-size: clamp(28px, 4vw, 36px);
    line-height: 1.2;
  }

  .helm-copy {
    flex: 1 1 340px;
    min-width: 0;
  }

  .helm-shot {
    flex: 1.4 1 480px;
    min-width: 0;
  }

  .helm-shot :global(img) {
    border: 1px solid var(--divider);
    border-radius: var(--radius-control);
    box-shadow: var(--shadow-raised);
  }

  @media (max-width: 719.98px) {
    .helm-copy,
    .helm-shot {
      flex-basis: 100%;
    }
  }

  .download-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr));
    gap: 24px;
    margin-top: clamp(32px, 5vw, 56px);
  }

  .download-card {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
    padding: var(--card-inset);
  }

  .download-card h3 {
    font-size: 20px;
  }

  .download-card .button {
    margin-top: 20px;
    font-size: 15px;
  }

  .panel p {
    color: var(--text-muted);
    font-size: 15px;
  }

  .nix {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 16px 32px;
    margin-top: 24px;
    padding: 24px var(--card-inset);
  }

  .nix h3 {
    font-size: 16px;
  }

  .nix p {
    margin-top: 4px;
  }

  code {
    max-width: 100%;
    padding: 10px 14px;
    overflow-x: auto;
    border-radius: var(--radius-control);
    background: var(--code-surface);
    font-family: var(--font-mono);
    font-size: 14px;
    white-space: nowrap;
  }

  @media (max-width: 400px) {
    code {
      font-size: 13px;
    }
  }

  .price {
    max-width: calc(640px + 2 * var(--gutter));
    padding-block: var(--section-space);
    text-align: center;
  }

  .price .button-row {
    margin-top: 32px;
  }
</style>
