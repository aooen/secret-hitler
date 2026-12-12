<script lang="ts">
  import type { GameView, Player } from '../shared/types'
  import { busy, send } from './session'
  import { policies } from './labels'
  import Modal from './Modal.svelte'

  let { game, players, close }: { game: GameView; players: Player[]; close: () => void } = $props()
  const offices = ['president', 'chancellor'] as const
  const titles = { president: '대통령', chancellor: '수상' }
  let audit = $derived(game.audit)
  let selected = $state<(typeof offices)[number] | null>(null)
  function name(id: string | null) {
    return players.find((p) => p.id === id)?.name ?? ''
  }
</script>

{#if audit}
  <Modal title="기밀 감사 보고서" {close}>
    <div class="audit">
      <div class="summary">
        <span>나만 볼 수 있어요</span>
        <b>감사 {audit.remaining}회 남음</b>
      </div>
      {#if audit.canAudit}
        <p>R{game.round} · 누구의 폐기 카드를 확인할까요?</p>
        <div class="choices">
          {#each offices as office}
            <button aria-pressed={selected === office} disabled={$busy} onclick={() => (selected = office)}>
              <small>{titles[office]}</small>
              {name(game[office])}
            </button>
          {/each}
        </div>
        <button
          class="primary"
          disabled={$busy || !selected}
          onclick={() => selected && send({ type: 'audit', office: selected })}
        >
          감사하기
        </button>
      {/if}
      {#each [...audit.reports].reverse() as report (report.round)}
        <article>
          <h3>R{report.round} · {name(report.target)} {titles[report.office]}</h3>
          <dl>
            <dt>폐기</dt>
            <dd>{policies[report.discard]}</dd>
            <dt>시행</dt>
            <dd>{policies[report.enacted]}</dd>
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
