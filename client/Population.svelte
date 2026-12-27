<script lang="ts">
  import { t } from './i18n'
  import { distribution } from '../shared/rules'
  import Icon from './Icon.svelte'
  let { n }: { n: number } = $props()
  let count = $derived(distribution(n))
</script>

<div class="people">
  <div class="total">{n}<small> / 16</small></div>
  {#if n < 5}
    <div class="group unknown">
      {#each Array(5) as _, i}
        <span style:opacity={i < n ? 1 : 0.26}><Icon name="boxicons:user-filled" size={17} /></span>
      {/each}
    </div>
    <p>{$t('population.needed', { count: 5 - n })}</p>
  {:else}
    <div class="group civil" aria-label={$t('population.liberals', { count: count.liberal })}>
      {#each Array(count.liberal) as _}<Icon name="boxicons:user-filled" size={16} />{/each}
    </div>
    <div
      class="group party"
      aria-label={count.fascist === 1
        ? $t('population.fascist')
        : $t('population.fascists', { count: count.fascist })}
    >
      <Icon name="lucide:chess-king" size={18} />
      {#each Array(count.fascist) as _}<Icon name="boxicons:user-filled" size={16} />{/each}
    </div>
  {/if}
</div>

<style>
  .people {
    display: grid;
    justify-items: center;
    gap: 8px;
    color: var(--cream);
  }
  .total {
    font-size: clamp(34px, 23cqw, 54px);
    font-weight: 900;
    line-height: 1.1;
    margin-bottom: 9px;
    letter-spacing: -0.03em;
  }
  small {
    font-size: 19px;
    font-weight: 600;
    opacity: 0.6;
  }
  .group {
    display: flex;
    justify-content: center;
    align-items: center;
  }
  .civil {
    color: #72d1c5;
  }
  .party {
    color: #fe815d;
  }
  .group :global(svg) {
    width: min(9.7cqw, 19px);
    height: auto;
  }
  p {
    font-size: 14px;
    opacity: 0.8;
    margin-top: 6px;
  }
</style>
