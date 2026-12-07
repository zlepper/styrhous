<script lang="ts">
  import Icon from '#lib/components/Icon.svelte';
  import { annualSaving, seatPrice } from '#lib/pricing.js';
  import CheckList from '#lib/site/CheckList.svelte';
  import PageMeta from '#lib/site/PageMeta.svelte';

  let cadence = $state<keyof typeof seatPrice>('monthly');
</script>

<PageMeta
  title="Pricing · Styrhous"
  description={`Styrhous is free for individuals, education, open source and small companies. Larger companies pay €${seatPrice.monthly} per seat per month.`}
/>

{#snippet question(title: string)}
  <summary>{title}<Icon name="chevron-down" size={20} /></summary>
{/snippet}

<section class="container intro">
  <h1>Pricing</h1>
  <p>Same app for everyone. Companies with 250+ people or €10M+ revenue pay per seat.</p>
</section>

<section class="container plans" aria-label="Plans">
  <article class="panel" aria-labelledby="free-heading">
    <div class="plan-heading"><h2 id="free-heading">Free</h2></div>
    <p class="audience">Individuals, education, open source and small companies.</p>
    <p class="price"><strong>€0</strong></p>
    <CheckList
      items={[
        'Every feature',
        'Commercial use included',
        'Companies under 250 people and €10M revenue',
        'No account needed'
      ]}
    />
    <a class="button large" href="/#download">Download</a>
  </article>

  <article class="business" aria-labelledby="business-heading">
    <div class="plan-heading">
      <h2 id="business-heading">Business</h2>
      <div class="cadence" role="group" aria-label="Billing period">
        <button
          type="button"
          aria-pressed={cadence === 'monthly'}
          onclick={() => (cadence = 'monthly')}>Monthly</button
        >
        <button type="button" aria-pressed={cadence === 'annual'} onclick={() => (cadence = 'annual')}>
          Yearly <span class="saving">Save €{annualSaving}</span>
        </button>
      </div>
    </div>
    <p class="audience">For companies with 250+ people or €10M+ revenue.</p>
    <p class="price" aria-live="polite">
      <strong>€{seatPrice[cadence]}</strong>
      <span>per seat / {cadence === 'monthly' ? 'month' : 'year'}</span>
    </p>
    <CheckList
      items={['Every feature', 'Up to 3 devices per seat', 'Team seats and billing', '30-day free trial']}
    />
    <!-- The trial starts with the first organization. -->
    <a class="button primary large" href="/sign-in?returnUrl=/organizations">Start free trial</a>
    <p class="muted">No card needed · Cancel any time</p>
  </article>
</section>

<section class="container questions">
  <h2>Questions</h2>
  <div class="question-list">
    <details>
      {@render question('Do I need to pay?')}
      <p>
        Only if your company has 250 or more people, or €10M or more in annual revenue. Everyone else
        uses Styrhous for free.
      </p>
    </details>
    <details>
      {@render question('Do I need a card for the trial?')}
      <p>No. It ends on its own and you aren't charged.</p>
    </details>
    <details>
      {@render question('Can I cancel?')}
      <p>Yes, any time from the billing page.</p>
    </details>
    <details>
      {@render question('Is the source code available?')}
      <p>Yes, on GitHub. See the <a href="/license">source license</a>.</p>
    </details>
  </div>
</section>

<style>
  .intro {
    padding-top: clamp(56px, 9vw, 112px);
    text-align: center;
  }

  h1 {
    font-size: clamp(38px, 7vw, 56px);
    letter-spacing: -0.02em;
    line-height: 1.08;
  }

  .intro p {
    max-width: 560px;
    margin: 24px auto 0;
    color: var(--text-secondary);
    font-size: clamp(17px, 2.4vw, 19px);
    line-height: 1.6;
  }

  .plans {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(340px, 100%), 1fr));
    gap: 24px;
    max-width: calc(960px + 2 * var(--gutter));
    padding-top: 56px;
  }

  article {
    display: flex;
    flex-direction: column;
    min-width: 0;
    padding: clamp(24px, 5vw, 40px);
    border: 1px solid transparent;
    border-radius: var(--radius-panel);
  }

  .business {
    border-color: var(--accent-outline);
    box-shadow: 0 0 0 3px var(--accent-tint);
  }

  .plan-heading {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  /* Side by side, both plans keep the same rhythm although only one has the period switch. */
  @media (min-width: 776px) {
    .plan-heading {
      min-height: 48px;
    }
  }

  .plan-heading h2 {
    font-size: 20px;
  }

  .cadence {
    display: inline-flex;
    gap: 4px;
    padding: 4px;
    border-radius: var(--radius-pill);
    background: var(--control-fill);
  }

  .cadence button {
    min-height: 40px;
    padding: 8px 14px;
    border: 0;
    border-radius: var(--radius-pill);
    background: transparent;
    color: var(--text-secondary);
    font-size: 15px;
    font-weight: 600;
    white-space: nowrap;
  }

  .cadence button[aria-pressed='true'] {
    background: var(--inverse-surface);
    color: var(--inverse-text);
  }

  .saving {
    margin-left: 4px;
    padding: 2px 8px;
    border-radius: var(--radius-pill);
    background: var(--success-tint);
    color: var(--success-text);
    font-size: 12px;
  }

  .audience {
    margin-top: 8px;
    color: var(--text-secondary);
    font-size: 15px;
    line-height: 1.6;
  }

  .price {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 8px;
    margin-top: 28px;
    color: var(--text-muted);
  }

  .price strong {
    color: var(--text-primary);
    font-size: 48px;
    letter-spacing: -0.02em;
    line-height: 58px;
  }

  article > .button {
    margin-top: 40px;
  }

  article :global(ul) {
    flex: 1 0 auto;
  }

  article > .muted {
    margin-top: 14px;
    text-align: center;
  }

  .questions {
    max-width: calc(760px + 2 * var(--gutter));
    padding-block: clamp(72px, 9vw, 120px) var(--section-space);
  }

  .questions h2 {
    font-size: clamp(28px, 4vw, 36px);
    letter-spacing: -0.025em;
    text-align: center;
  }

  .question-list {
    margin-top: 48px;
    border-top: 1px solid var(--divider);
  }

  details {
    border-bottom: 1px solid var(--divider);
  }

  summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding-block: 24px;
    font-size: 17px;
    font-weight: 600;
    list-style: none;
  }

  summary::-webkit-details-marker {
    display: none;
  }

  summary :global(svg) {
    color: var(--text-muted);
  }

  details[open] summary :global(svg) {
    transform: rotate(180deg);
  }

  details p {
    padding-bottom: 24px;
    color: var(--text-secondary);
    line-height: 1.7;
  }
</style>
