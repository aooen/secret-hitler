<script lang="ts">
  import type { GameView, Player } from '../shared/types'
  import { t } from './i18n'
  import { busy, send } from './session'
  import { policies } from './labels'
  import Modal from './Modal.svelte'

  let { game, players, close }: { game: GameView; players: Player[]; close: () => void } = $props()
  const offices = ['president', 'chancellor'] as const
  let audit = $derived(game.audit)
  let selected = $state<(typeof offices)[number] | null>(null)
  function name(id: string | null) {
    return players.find((p) => p.id === id)?.name ?? ''
  }
</script>

{#if audit}
  <Modal title={$t('audit.report')} {close}>
    <div class="audit">
      <div class="summary">
        <span>{$t('audit.private')}</span>
        <b>{$t('audit.remaining', { count: audit.remaining })}</b>
      </div>
      {#if audit.canAudit}
        <p>R{game.round} · {$t('audit.choose')}</p>
        <div class="choices">
          {#each offices as office}
            <button aria-pressed={selected === office} disabled={$busy} onclick={() => (selected = office)}>
              <small>{$t('office.' + office)}</small>
              {name(game[office])}
            </button>
          {/each}
        </div>
        <button
          class="primary"
          disabled={$busy || !selected}
          onclick={() => selected && send({ type: 'audit', office: selected })}
        >
          {$t('audit.inspect')}
        </button>
      {/if}
      {#each [...audit.reports].reverse() as report (report.round)}
        <article>
          <h3>
            R{report.round} · {$t('audit.officer', {
              name: name(report.target),
              office: $t('office.' + report.office),
            })}
          </h3>
          <dl>
            <dt>{$t('audit.discarded')}</dt>
            <dd>{$policies[report.discard]}</dd>
            <dt>{$t('audit.enacted')}</dt>
            <dd>{$policies[report.enacted]}</dd>
          </dl>
        </article>
      {/each}
    </div>
  </Modal>
{/if}

<style>
  .audit {
    text-align: left;
    font-size: 14px;
    font-weight: 600;
  }
  .summary {
    display: flex;
    justify-content: space-between;
    gap: 6px;
    color: var(--muted);
    font-size: 13px;
  }
  p {
    margin: 16px 0 10px;
  }
  .choices {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
    margin-bottom: 12px;
  }
  .choices button {
    padding: 9px 6px;
    border-radius: 9px;
    border: 2px solid var(--line);
  }
  .choices button[aria-pressed='true'] {
    border-color: var(--ink);
    background: var(--cream);
  }
  small {
    display: block;
    margin-bottom: 3px;
    font-size: 12px;
    color: var(--muted);
  }
  article {
    margin-top: 18px;
    border-top: 1px solid var(--line);
    padding-top: 12px;
  }
  h3 {
    font-weight: 850;
    font-size: 16px;
  }
  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 5px 16px;
    margin-top: 8px;
  }
  dt {
    color: var(--muted);
  }
  dd {
    font-weight: 800;
  }
</style>
