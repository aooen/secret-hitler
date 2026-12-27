<script lang="ts">
  import type { PolicyRecord } from '../shared/types'
  import { t } from './i18n'
  let { minutes }: { minutes: NonNullable<PolicyRecord['minutes']> } = $props()
</script>

<div class="claims">
  {#each ['president', 'chancellor'] as const as office}
    {@const title = $t('office.' + office)}
    {@const count = office === 'president' ? 3 : 2}
    {@const liberal = minutes[office]}
    <div aria-label={$t('minutes.claim', { office: title, liberal, fascist: count - liberal })}>
      {title}
      {#each Array(count) as _, i}
        <i class:liberal={i < liberal} aria-hidden="true"></i>
      {/each}
    </div>
  {/each}
  {#if minutes.conflict}<b>{$t('minutes.conflict')}</b>{/if}
</div>

<style>
  .claims,
  .claims div {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 3px;
    font-size: clamp(12px, 3.5vw, 14px);
    font-weight: 700;
    color: var(--ink);
  }
  .claims {
    gap: 12px;
    flex-wrap: wrap;
    row-gap: 2px;
  }
  i {
    width: 0.78em;
    height: 1.12em;
    border-radius: 2px;
    background: var(--fas);
  }
  i.liberal {
    background: var(--jade);
  }
  b {
    color: var(--fas);
    font-weight: 850;
  }
</style>
