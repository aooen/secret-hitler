<script lang="ts">
  import type { GameView, Player } from '../shared/types'
  import { roles, policies } from './labels'
  import { busy, send } from './session'
  import Icon from './Icon.svelte'
  import PlayerName from './PlayerName.svelte'
  let { game, players, me, host }: { game: GameView; players: Player[]; me: Player; host: boolean } = $props()
  let liberal = $derived(game.winner === 'liberal')
</script>

<div class="page">
  <div class="banner" class:liberal>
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
  <h2>역할 공개</h2>
  <div class="results">
    {#each players as p}
      <div class="member">
        <PlayerName player={p} self={p.id === me.id} compact />
        <strong class:teal={game.roles[p.id] === 'liberal'}>{roles[game.roles[p.id]]}</strong>
      </div>
    {/each}
  </div>
  {#if host}
    <button class="primary" disabled={$busy} onclick={() => send({ type: 'reset' })}>
      대기실로 돌아가기<Icon name="lucide:arrow-right" />
    </button>
  {:else}
    <p class="muted text-center text-sm">방장이 대기실로 돌아가면 함께 이동해요</p>
  {/if}
</div>

<style>
  .page {
    gap: clamp(10px, 2.5dvh, 24px);
    justify-content: center;
  }
  .banner {
    display: flex;
    background: var(--fas);
    color: var(--cream);
    padding: 16px 8px 0 0;
    border-radius: 16px;
    align-items: center;
    gap: 8px;
    overflow: hidden;
    animation: pop-in 0.5s;
  }
  .banner.liberal {
    background: var(--teal);
  }
  .banner img {
    width: 30%;
    margin-left: -4%;
    align-self: flex-end;
  }
  .banner div {
    padding: 0 4px 15px;
  }
  h1 {
    font-size: clamp(22px, 6.3vw, 34px);
    font-weight: 900;
  }
  .banner p {
    font-size: 14px;
    font-weight: 600;
  }
  h2 {
    font-size: 18px;
    font-weight: 850;
  }
  .results {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0 12px;
    overflow: auto;
  }
  .member {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: clamp(13px, 3.6vw, 16px);
    font-weight: 700;
    border-bottom: 1px solid var(--line);
    padding: clamp(5px, 1.2dvh, 15px) 0;
    gap: 4px;
  }
  strong {
    font-size: 0.9em;
    color: var(--fas);
    flex-shrink: 0;
  }
  .teal {
    color: var(--teal);
  }
</style>
