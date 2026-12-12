<script lang="ts">
  import type { GameView, Party } from '../shared/types'
  import { powers } from './labels'
  import Icon from './Icon.svelte'
  import Modal from './Modal.svelte'
  let { game }: { game: GameView } = $props()
  const parties: Party[] = ['liberal', 'fascist']
  let zoom = $state(false)
  let shuffled = $state(false)
  let previous = 0
  let mounted = false
  $effect(() => {
    const count = game.shuffles
    if (mounted && count > previous) {
      shuffled = true
      const timer = setTimeout(() => (shuffled = false), 1150)
      previous = count
      return () => clearTimeout(timer)
    }
    mounted = true
    previous = count
  })
</script>

{#snippet board()}
  <span class="board">
    <span class="tracks">
      {#each parties as party}
        {@const liberal = party === 'liberal'}
        {@const limit = liberal ? 5 : 6}
        <span class="column {party}">
          <span class="label">
            <span class="emblem" style:mask-image={'url(./art/' + (liberal ? 'bird' : 'skull') + '.png)'}
            ></span>
            <span>{liberal ? '자유' : '파시스트'}</span>
            <b>{game.policies[party]}</b>
          </span>
          {#each Array(limit) as _, i}
            {@const done = game.policies[party] > i}
            {@const power = !liberal ? game.board[i] : null}
            <span class="slot" class:done class:critical={!liberal && i >= 2}>
              <span class="content">
                <span class="num">{i + 1}</span>
                {#if power}
                  <span>{powers[power]}{i === 4 ? ' · 거부권' : ''}</span>
                {:else if i === limit - 1}
                  승리
                {/if}
              </span>
              {#if done}<span class="check"><Icon name="boxicons:check-circle-filled" size={19} /></span>{/if}
            </span>
          {/each}
          {#if liberal}<span class="expand"><Icon name="lucide:zoom-in" size={13} /> 확대</span>{/if}
        </span>
      {/each}
    </span>
    <span class="tracker">
      선거 마커
      <span class="flex items-center gap-1.5">
        {#each [1, 2, 3] as step}
          <span class="point" class:marked={step <= game.tracker}></span>
        {/each}
      </span>
    </span>
    <span class="deck">
      <span class="pile"><span class="stack"></span> 정책 <b>{game.draw}</b></span>
      <span class="pile"><span class="stack discard"></span> 폐기 <b>{game.discard}</b></span>
      {#if shuffled}
        {#each [0, 1, 2, 3] as n}<span class="stack flying" style:animation-delay={n * 120 + 'ms'}
          ></span>{/each}
      {/if}
    </span>
  </span>
{/snippet}

<button class="summary" onclick={() => (zoom = true)} aria-label="정책 현황 확대">
  {@render board()}
</button>
{#if zoom}
  <Modal title="정책 현황" close={() => (zoom = false)}>
    <div class="zoom">{@render board()}</div>
    <div class="mt-4 flex items-center gap-2 text-sm font-bold">
      <Icon name="lucide:chess-king" size={18} />
      {game.policies.fascist >= 3
        ? '히틀러가 수상으로 당선되면 파시스트 승리'
        : '파시스트 정책 3개부터 히틀러 당선 시 승리'}
    </div>
  </Modal>
{/if}

<style>
  .summary {
    width: 100%;
    height: 100%;
    max-height: 390px;
    display: block;
    container-type: size;
  }
  .zoom {
    height: min(53dvh, 470px);
    padding: 16px;
    border-radius: 14px;
    background: var(--dark);
    color: var(--paper);
    container-type: size;
  }
  .board {
    --height: min(10.15cqh, 42px);
    --gap: min(1cqh, 5px);
    display: flex;
    flex-direction: column;
    justify-content: center;
    height: 100%;
    width: 100%;
    gap: 2.2cqh;
    font-weight: 700;
    font-size: clamp(10px, min(6.35cqw, 4.9cqh), 16px);
  }
  .tracks {
    display: grid;
    grid-template-columns: 38fr 62fr;
    gap: 3.2cqw;
  }
  .column {
    display: flex;
    flex-direction: column;
    gap: var(--gap);
  }
  .liberal {
    --accent: #8cdbd2;
    --tint: #3b989241;
  }
  .fascist {
    --accent: #ff9779;
    --tint: #e8813a21;
  }
  .label {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 1cqw;
    color: var(--accent);
    height: var(--height);
    font-weight: 800;
  }
  .emblem {
    width: min(8cqw, 7cqh);
    aspect-ratio: 1;
    mask-size: contain;
    mask-repeat: no-repeat;
    mask-position: center;
    background: currentColor;
  }
  .label b {
    color: var(--paper);
    font-weight: 900;
    font-size: 1.2em;
    margin-left: 0.15em;
  }
  .slot {
    display: grid;
    place-items: center;
    height: var(--height);
    background: var(--tint);
    border-radius: 4px;
    color: var(--accent);
    border: 1px solid color-mix(in srgb, var(--accent) 40%, transparent);
    position: relative;
    overflow: hidden;
  }
  .critical {
    color: white;
    background: var(--fas);
    border-color: #da5c41;
  }
  .content {
    display: flex;
    gap: 0.46em;
    align-items: center;
    justify-content: center;
    font-weight: 700;
    font-size: 0.91em;
    white-space: nowrap;
  }
  .num {
    opacity: 0.8;
    font-size: 0.98em;
    font-variant-numeric: tabular-nums;
  }
  .done .content {
    filter: blur(3px);
    opacity: 0.4;
  }
  .check {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    animation: stamp-in 0.5s;
  }
  .check :global(svg) {
    width: auto;
    height: calc(var(--height) * 0.82);
  }
  .expand {
    height: var(--height);
    display: flex;
    justify-content: center;
    gap: 3px;
    align-items: center;
    font-size: 0.92em;
    font-weight: 600;
    opacity: 0.78;
  }
  .zoom .expand {
    visibility: hidden;
  }
  .tracker {
    display: flex;
    gap: 8px;
    align-items: center;
    justify-content: center;
    color: #e5e3d7;
    height: 7cqh;
    font-weight: 550;
  }
  .point {
    width: 1em;
    height: 1em;
    border: 1.5px solid #e8ddbfad;
    border-radius: 100%;
    background: #20211f;
  }
  .point.marked {
    background: var(--orange);
    border-color: #ffcd81;
    animation: stamp-in 0.4s;
  }
  .deck {
    position: relative;
    display: grid;
    grid-template-columns: 1fr 1fr;
    height: 9cqh;
    font-size: 0.97em;
  }
  .pile {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.45em;
  }
  .stack {
    display: inline-block;
    width: 0.96em;
    height: 1.32em;
    border-radius: 2px;
    border: 1px solid var(--cream);
    background: var(--cream);
    box-shadow:
      inset 0 0 0 1px var(--dark),
      -2px 2px var(--dark),
      -3px 3px #fff7d6af;
  }
  .discard {
    background: #99978b;
  }
  .pile b {
    font-size: 1.25em;
    font-weight: 850;
  }
  .flying {
    position: absolute;
    top: 10%;
    left: 60%;
    background: var(--cream);
    animation: shuffle 0.65s both;
  }
  @keyframes shuffle {
    from {
      opacity: 0;
    }
    10% {
      opacity: 1;
    }
    50% {
      transform: translateY(-24px) rotate(40deg);
    }
    to {
      left: 10%;
      transform: rotate(90deg);
      opacity: 0;
    }
  }
  @keyframes stamp-in {
    from {
      transform: scale(2);
      opacity: 0.1;
    }
  }
</style>
