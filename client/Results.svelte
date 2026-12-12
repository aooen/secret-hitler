<script lang="ts">
  import type { GameView } from '../shared/types'
  import { policies } from './labels'
  import { busy, send } from './session'
  import Icon from './Icon.svelte'
  let { game, host }: { game: GameView; host: boolean } = $props()
  let liberal = $derived(game.winner === 'liberal')
</script>

<div class="results">
  {#if game.reason === 'stopped'}
    <div class="banner stopped" role="status">
      <h1>게임 종료 · 역할 공개</h1>
      <p>방장이 승패 없이 이번 판을 종료했습니다</p>
    </div>
  {:else}
    <div class="banner" class:liberal role="status">
      <img
        src="./art/{liberal ? 'liberal' : game.reason === 'elected' ? 'hitler' : 'fascist'}-person.png"
        alt=""
      />
      <div>
        <h1>{liberal ? '자유당' : '파시스트'} 승리</h1>
        <p>
          {game.reason === 'elected'
            ? '히틀러가 수상에 당선됐습니다'
            : game.reason === 'executed'
              ? '히틀러가 처형됐습니다'
              : game.winner && policies[game.winner] + ' ' + game.policies[game.winner] + '개 시행'}
        </p>
      </div>
    </div>
  {/if}
  {#if host}
    <button class="primary" disabled={$busy} onclick={() => send({ type: 'reset' })}>
      대기실로 돌아가기<Icon name="lucide:arrow-right" />
    </button>
  {:else}
    <p class="muted text-center text-sm">방장이 대기실로 돌아가면 함께 이동해요</p>
  {/if}
</div>

<style>
  .results {
    display: grid;
    gap: clamp(8px, 1.6dvh, 16px);
    align-content: center;
    flex-shrink: 0;
    padding-bottom: 4px;
  }
  .banner {
    position: relative;
    background: var(--fas);
    color: var(--cream);
    padding: clamp(8px, 1.5dvh, 16px) 8px;
    border-radius: 14px;
    text-align: center;
    overflow: hidden;
    animation: pop-in 0.5s;
  }
  .banner.liberal {
    background: var(--teal);
  }
  .banner.stopped {
    background: var(--dark);
  }
  .banner img {
    position: absolute;
    width: 23%;
    top: 7%;
    left: -2%;
  }
  .banner div {
    margin-left: 15%;
  }
  h1 {
    font-size: clamp(20px, min(6.5vw, 3.4dvh), 30px);
    font-weight: 900;
  }
  .banner p {
    font-size: clamp(12px, 3.6vw, 15px);
    font-weight: 600;
  }
  @media (orientation: landscape) and (max-height: 535px) {
    .banner p {
      font-size: 12px;
    }
  }
</style>
