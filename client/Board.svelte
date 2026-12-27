<script lang="ts">
  import type { GameView, Player } from '../shared/types'
  import { t } from './i18n'
  import { parties, powers } from './labels'
  import Icon from './Icon.svelte'
  import PolicyDetails from './PolicyDetails.svelte'
  let { game, players }: { game: GameView; players: Player[] } = $props()
  let panel = $state<'history' | 'deck' | null>(null)
  let focusSlot = $state<string>()
  function openHistory(event: MouseEvent) {
    focusSlot = (event.target as Element).closest<HTMLElement>('[data-slot]')?.dataset.slot
    panel = 'history'
  }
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

<div class="summary">
  <div class="board">
    <button class="tracks" onclick={openHistory} aria-label={$t('board.history')}>
      {#each parties as party}
        {@const liberal = party === 'liberal'}
        {@const limit = liberal ? 5 : 6}
        <span class="column {party}">
          <span class="label">
            <span class="emblem" style:mask-image={'url(./art/' + (liberal ? 'bird' : 'skull') + '.png)'}
            ></span>
            <span>{$t('board.' + party)}</span>
            <b>{game.policies[party]}</b>
          </span>
          {#each Array(limit) as _, i}
            {@const done = game.policies[party] > i}
            {@const power = !liberal ? game.board[i] : null}
            <span
              class="slot"
              class:done
              class:critical={!liberal && i >= 2}
              data-slot={done ? party + (i + 1) : undefined}
            >
              <span class="content">
                <span class="num">{i + 1}</span>
                {#if power}
                  <span>{i === 4 ? $t('board.withVeto', { power: $powers[power] }) : $powers[power]}</span>
                {:else if i === limit - 1}
                  {$t('board.win')}
                {/if}
              </span>
              {#if done}<span class="check"><Icon name="boxicons:check-circle-filled" size={19} /></span>{/if}
            </span>
          {/each}
        </span>
      {/each}
    </button>
    <span class="tracker">
      {$t('board.tracker')}
      <span class="flex items-center gap-1.5">
        {#each [1, 2, 3] as step}
          <span class="point" class:marked={step <= game.tracker}></span>
        {/each}
      </span>
    </span>
    <button class="deck" onclick={() => (panel = 'deck')} aria-label={$t('board.deck')}>
      <span class="pile"><span class="stack"></span> {$t('board.draw')} <b>{game.draw}</b></span>
      <span class="pile">
        <span class="stack discard"></span>
        {$t('board.discard')} <b>{game.discard}</b>
      </span>
      {#if shuffled}
        {#each [0, 1, 2, 3] as n}<span class="stack flying" style:animation-delay={n * 120 + 'ms'}
          ></span>{/each}
      {/if}
    </button>
  </div>
</div>
{#if panel}
  <PolicyDetails {panel} {game} {players} {focusSlot} close={() => (panel = null)} />
{/if}

<style>
  .summary {
    width: 100%;
    height: 100%;
    max-height: 390px;
    display: block;
    container-type: size;
  }
  .board {
    --height: min(9.8cqh, 42px);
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
    line-height: 1.05;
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
    height: clamp(28px, 13cqh, 46px);
    border-radius: 7px;
    background: #ffffff0d;
    font-size: 0.97em;
  }
  .deck:active,
  .tracks:active {
    opacity: 0.8;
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
