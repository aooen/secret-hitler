<script lang="ts">
  import { t } from './i18n'
  import type { Vote } from '../shared/types'
  import { busy, send, covered } from './session'
  import Icon from './Icon.svelte'

  const choices: Vote[] = ['ja', 'nein']
  let held = $state<Vote | null>(null)
  let dx = $state(0),
    dy = $state(0)
  let startX = 0,
    startY = 0,
    pointer = -1
  let armed = $derived(dy < -47)

  function grab(event: PointerEvent, choice: Vote) {
    if ($busy || !event.isPrimary || event.button !== 0) return
    held = choice
    pointer = event.pointerId
    startX = event.clientX
    startY = event.clientY
    dx = dy = 0
    ;(event.currentTarget as HTMLElement).setPointerCapture(pointer)
  }
  function move(e: PointerEvent) {
    if (held && pointer === e.pointerId) {
      dx = e.clientX - startX
      dy = Math.min(10, e.clientY - startY)
    }
  }
  function drop(e: PointerEvent) {
    if (pointer !== e.pointerId) return
    move(e)
    if (held && armed) void send({ type: 'vote', vote: held })
    held = null
  }
  $effect(() => {
    if ($covered) held = null
  })
</script>

<div class="ballots" class:armed>
  <p><Icon name="lucide:arrow-up" size={15} />{armed ? $t('ballots.release') : $t('ballots.drag')}</p>
  <div class="flex justify-center gap-4">
    {#each choices as choice}
      {@const label = choice === 'ja' ? $t('ballots.yes') : $t('ballots.no')}
      <div class="choice">
        <button
          aria-label={label}
          class:held={held === choice}
          style:--x={(held === choice ? dx : 0) + 'px'}
          style:--y={(held === choice ? dy : 0) + 'px'}
          disabled={$busy}
          onpointerdown={(e) => grab(e, choice)}
          onpointermove={move}
          onpointerup={drop}
          onpointercancel={() => (held = null)}
          oncontextmenu={(e) => e.preventDefault()}
          onclick={(e) => {
            if (e.detail === 0) void send({ type: 'vote', vote: choice })
          }}
        >
          <img src="./art/{choice}.png" alt={label} />
        </button>
        <span aria-hidden="true">{label}</span>
      </div>
    {/each}
  </div>
</div>

<style>
  .ballots {
    position: relative;
    z-index: 2;
  }
  p {
    font-weight: 650;
    font-size: 13px;
    color: var(--muted);
    margin-bottom: 7px;
    display: flex;
    gap: 4px;
    align-items: center;
    justify-content: center;
  }
  button {
    position: relative;
    width: min(30vw, 14.5dvh, 132px);
    touch-action: none;
    transform: translate(var(--x), var(--y)) rotate(-5deg);
    transition: transform 0.19s;
    filter: drop-shadow(0 3px 2px #322a1b44);
    cursor: grab;
    -webkit-touch-callout: none;
  }
  .choice {
    display: grid;
    justify-items: center;
    gap: 7px;
    font-size: 14px;
    font-weight: 800;
  }
  .choice:last-child button {
    transform: translate(var(--x), var(--y)) rotate(5deg);
  }
  .choice button.held {
    z-index: 2;
    transform: translate(var(--x), var(--y)) scale(1.18);
    transition: none;
    filter: drop-shadow(0 8px 8px #322a1b55);
    cursor: grabbing;
  }
  .armed .held {
    outline: 3px solid var(--orange);
    outline-offset: 3px;
    border-radius: 5px;
  }
  .armed p {
    color: var(--fas);
  }
  img {
    border-radius: 4px;
    aspect-ratio: 1.447;
  }
  @media (orientation: landscape) and (max-height: 535px) {
    button {
      width: min(16vw, 29dvh);
    }
  }
</style>
