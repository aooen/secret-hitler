<script lang="ts">
  import { onMount } from 'svelte'
  import type { GameView, Player } from '../shared/types'
  import { initialDeck } from '../shared/rules'
  import { parties, policies } from './labels'
  import Icon from './Icon.svelte'
  import Modal from './Modal.svelte'
  import MinutesSummary from './MinutesSummary.svelte'

  let {
    panel,
    game,
    players,
    focusSlot,
    close,
  }: {
    panel: 'history' | 'deck'
    game: GameView
    players: Player[]
    focusSlot?: string
    close: () => void
  } = $props()
  let records = $derived([...game.policyHistory].reverse())
  let enacted = $derived(game.policies.liberal + game.policies.fascist)
  let pending = $derived(initialDeck.liberal + initialDeck.fascist - enacted - game.draw - game.discard)
  let history = $state<HTMLDivElement>()
  function name(id: string | null) {
    return players.find((p) => p.id === id)?.name ?? '—'
  }
  onMount(() => {
    history?.querySelector('.selected')?.scrollIntoView({ block: 'nearest' })
  })
</script>

{#if panel === 'history'}
  <Modal title="정책 시행 기록" {close}>
    <div class="history" bind:this={history}>
      {#if records.length}
        <table>
          <thead>
            <tr><th>회차</th><th>정책</th><th>대통령</th><th>수상</th></tr>
          </thead>
          <tbody>
            {#each records as record (record.round)}
              <tr class:selected={focusSlot === record.party + record.slot}>
                <td>R{record.round}</td>
                <td>
                  <span class={record.party}>
                    {record.party === 'liberal' ? '자유' : '파시스트'}
                    {record.slot}
                  </span>
                </td>
                {#if record.chaos}
                  <td colspan="2" class="muted">혼란으로 자동 시행</td>
                {:else}
                  <td>{name(record.president)}</td>
                  <td>{name(record.chancellor)}</td>
                {/if}
              </tr>
              {#if record.minutes}
                <tr class:selected={focusSlot === record.party + record.slot}>
                  <td colspan="4" class="extra">
                    <MinutesSummary minutes={record.minutes} />
                  </td>
                </tr>
              {/if}
              {#if record.inquiry}
                {@const result = record.inquiry}
                <tr class:selected={focusSlot === record.party + record.slot}>
                  <td colspan="4" class="extra">
                    <b>
                      국정조사 · {result.liberal === null
                        ? '인원 미달'
                        : '자유 ' + result.liberal + '장 / 파시스트 ' + (3 - result.liberal) + '장'}
                    </b>
                    <div>요구자 {result.requesters.map(name).join(', ') || '없음'}</div>
                  </td>
                </tr>
              {/if}
            {/each}
          </tbody>
        </table>
      {/if}
      {#if !enacted}
        <p class="empty">아직 시행된 정책이 없어요.</p>
      {:else if records.length < enacted}
        <p class="empty">
          이전 버전에서 시행한 정책 {enacted - records.length}개의 정부 기록은 남아 있지 않아요.
        </p>
      {/if}
    </div>
    {#if game.phase !== 'end'}
      <p class="note">
        <Icon name="lucide:chess-king" size={18} />
        {game.policies.fascist >= 3
          ? '히틀러가 수상으로 당선되면 파시스트 승리'
          : '파시스트 정책 3개부터 히틀러 당선 시 승리'}
      </p>
    {/if}
  </Modal>
{:else}
  <Modal title="정책 카드 더미" {close}>
    <div class="piles">
      <div>정책 더미<strong>{game.draw}장</strong></div>
      <div>폐기 더미<strong>{game.discard}장</strong></div>
    </div>
    <div class="counts">
      <span>입법 중 {pending}장</span>
      <span>시행 완료 {enacted}장</span>
      <span>다시 섞기 {game.shuffles}회</span>
    </div>
    <h3>아직 시행되지 않은 정책</h3>
    {#each parties as party}
      <div class="remaining">
        <img src="./art/{party}.png" alt="" width="29" />
        {policies[party]}
        <strong>{initialDeck[party] - game.policies[party]}장</strong>
        <span class="muted">/ {initialDeck[party]}장</span>
      </div>
    {/each}
    <p class="muted mt-2 text-xs">정책 더미와 폐기 더미, 입법 중인 카드를 합한 수예요.</p>
  </Modal>
{/if}

<style>
  .history {
    overflow: auto;
    max-height: 55dvh;
    scroll-padding-top: 36px;
  }
  table {
    width: 100%;
    table-layout: fixed;
    font-size: clamp(12px, 3.6vw, 15px);
    text-align: center;
    font-weight: 700;
  }
  th {
    position: sticky;
    top: 0;
    color: var(--muted);
    background: var(--paper);
    font-size: 13px;
    padding-bottom: 8px;
  }
  th:first-child {
    width: 13%;
  }
  th:nth-child(2) {
    width: 30%;
  }
  td {
    padding: 10px 2px;
    border-block: 1px solid var(--line);
    text-wrap: balance;
  }
  td:first-child {
    color: var(--muted);
    font-size: 0.92em;
  }
  td.extra {
    text-align: left;
    padding: 7px 9px;
    font-weight: 550;
    background: #e2dccb38;
  }
  td span {
    display: inline-block;
    border-radius: 5px;
    padding: 4px 5px;
    font-size: 0.93em;
    color: white;
    white-space: nowrap;
  }
  .liberal {
    background: var(--teal);
  }
  .fascist {
    background: var(--fas);
  }
  .selected {
    background: #ffe2b2;
  }
  .empty {
    padding: 22px 0;
    text-align: center;
    font-weight: 600;
    color: var(--muted);
  }
  .note {
    display: flex;
    gap: 6px;
    align-items: center;
    margin-top: 16px;
    font-size: clamp(12px, 3.4vw, 14px);
    font-weight: 700;
  }
  .piles {
    display: grid;
    grid-template-columns: 1fr 1fr;
    text-align: center;
    background: var(--dark);
    color: var(--cream);
    border-radius: 12px;
    padding: 14px 0;
    font-size: 14px;
    font-weight: 600;
  }
  .piles div + div {
    border-left: 1px solid #fff7d64f;
  }
  .piles strong {
    display: block;
    font-size: 26px;
    font-weight: 900;
  }
  .counts {
    display: flex;
    justify-content: space-between;
    padding: 12px 0 18px;
    font-weight: 650;
    font-size: clamp(12px, 3.5vw, 14px);
    color: var(--muted);
    border-bottom: 1px solid var(--line);
  }
  h3 {
    margin: 18px 0 8px;
    font-weight: 850;
  }
  .remaining {
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 6px 0;
    font-weight: 650;
  }
  .remaining strong {
    margin-left: auto;
    font-size: 18px;
    font-weight: 850;
  }
</style>
