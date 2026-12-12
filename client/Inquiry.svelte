<script lang="ts">
  import type { GameView, Player } from '../shared/types'
  import { busy, send } from './session'
  import Modal from './Modal.svelte'
  import Icon from './Icon.svelte'
  let { game, players, dead }: { game: GameView; players: Player[]; dead: boolean } = $props()
  let poll = $derived(game.inquiry)
  let result = $derived(game.policyHistory.at(-1)?.inquiry)
  let open = $state(false)
</script>

{#if poll}
  <div class="poll">
    <span>국정조사 {poll.remaining}회 남음 · {poll.required}명 필요</span>
    <b>{poll.submitted} / {players.length - game.dead.length} 제출</b>
  </div>
  {#if !dead && poll.mine === null}
    <div class="flex w-full gap-2">
      <button class="secondary" disabled={$busy} onclick={() => send({ type: 'inquiry', request: false })}>
        요구 안 함
      </button>
      <button class="primary" disabled={$busy} onclick={() => send({ type: 'inquiry', request: true })}>
        국정조사 요구
      </button>
    </div>
  {:else}
    <span class="text-sm">
      {dead ? '' : poll.mine ? '요구 제출 · ' : '요구 안 함 · '}전원 제출 후 공개됩니다
    </span>
  {/if}
{:else if result}
  {@const count = result.liberal}
  <button class="result" onclick={() => (open = true)}>
    국정조사 · {count === null ? '요구 인원 미달' : '자유 ' + count + '장 / 파시스트 ' + (3 - count) + '장'}
    <Icon name="lucide:chevron-right" size={16} />
  </button>
  {#if open}
    <Modal title="국정조사 결과" close={() => (open = false)}>
      <div class="text-left font-semibold">
        <p>조사 요구 {result.requesters.length}명</p>
        <p class="muted my-2">
          {players
            .filter((p) => result.requesters.includes(p.id))
            .map((p) => p.name)
            .join(', ')}
        </p>
        {#if count === null}
          <p>요구 인원이 부족해 조사를 진행하지 않았습니다.</p>
        {:else}
          <p>대통령이 받은 정책 카드</p>
          <p>자유 {count}장 · 파시스트 {3 - count}장</p>
        {/if}
      </div>
    </Modal>
  {/if}
{/if}

<style>
  .poll {
    width: 100%;
    display: flex;
    justify-content: space-between;
    gap: 5px;
    font-size: clamp(12px, 3.55vw, 15px);
    font-weight: 650;
  }
  .result {
    display: flex;
    align-items: center;
    padding: 7px 10px;
    background: #f2ebd8;
    border-radius: 8px;
    font-size: 14px;
  }
  @media (max-height: 675px) {
    .primary,
    .secondary {
      min-height: 38px;
      font-size: 14px;
      padding: 0 6px;
    }
  }
</style>
