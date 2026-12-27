<script lang="ts">
  import type { GameView, Player } from '../shared/types'
  import { art, t } from './i18n'
  import { busy, send } from './session'
  import Icon from './Icon.svelte'

  let { game, me }: { game: GameView; me: Player } = $props()
  let count = $derived(game.president === me.id ? 3 : game.chancellor === me.id ? 2 : 0)
  let submitted = $derived(game.minutesSubmitted.includes(me.id))
  let selected = $state<number | null>(null)

  function submit() {
    if (selected !== null && !submitted) void send({ type: 'report', liberal: selected })
  }
</script>

{#if count && !submitted}
  <h2>{$t('minutes.choose', { count })}</h2>
  <div class="choices" role="group" aria-label={$t('minutes.composition')}>
    {#each Array(count + 1) as _, liberal}
      <button
        disabled={$busy}
        aria-pressed={selected === liberal}
        aria-label={$t('minutes.cards', { liberal, fascist: count - liberal })}
        onclick={() => (selected = liberal)}
      >
        <span>
          {#each Array(count) as _, i}
            <img src="{$art}{i < liberal ? 'liberal' : 'fascist'}.png" alt="" />
          {/each}
        </span>
        {$t('minutes.liberal', { count: liberal })}
      </button>
    {/each}
  </div>
  <button class="primary" disabled={$busy || selected === null} onclick={submit}>
    <Icon name="lucide:lock" size={17} />{$t('minutes.seal')}
  </button>
{:else}
  <h2>
    <Icon name="lucide:lock" size={17} />
    {submitted ? $t('minutes.sealed') : $t('minutes.pending')} · {game.minutesSubmitted.length}/2
  </h2>
  <p>{$t('minutes.hint')}</p>
{/if}

<style>
  h2 {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: clamp(15px, 4.5vw, 19px);
    font-weight: 800;
  }
  p {
    font-size: clamp(12px, 3.6vw, 15px);
    color: var(--muted);
    font-weight: 600;
  }
  .choices {
    display: flex;
    gap: 6px;
    width: 100%;
    container-type: inline-size;
  }
  .choices button {
    flex: 1;
    min-width: 0;
    border: 2px solid var(--line);
    border-radius: 9px;
    padding: 6px 0 4px;
    font-size: clamp(11px, 4.3cqw, 14px);
  }
  .choices button[aria-pressed='true'] {
    border-color: var(--ink);
    background: #ffdfb9;
  }
  span {
    display: flex;
    gap: 2px;
    justify-content: center;
    margin-bottom: 3px;
  }
  img {
    width: min(5.6cqw, 22px);
    aspect-ratio: 314/482;
  }
</style>
