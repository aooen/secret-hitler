<script lang="ts">
  import { art, t } from './i18n'
  import { needsConfirmation } from '../shared/rules'
  import type { GameView, RoomView, Player } from '../shared/types'
  import { policies, powers, symbols } from './labels'
  import { busy, send } from './session'
  import Ballots from './Ballots.svelte'
  import Inquiry from './Inquiry.svelte'
  import Minutes from './Minutes.svelte'
  import MinutesSummary from './MinutesSummary.svelte'
  import Icon from './Icon.svelte'
  import Modal from './Modal.svelte'
  let {
    game: g,
    room,
    me,
    selecting,
    list,
  }: {
    game: GameView
    room: RoomView
    me: Player
    selecting: boolean
    list: () => void
  } = $props()
  let host = $derived(room.host.id === me.id)
  let president = $derived(g.president === me.id)
  let chancellor = $derived(g.chancellor === me.id)
  let dead = $derived(g.dead.includes(me.id))
  let request = $state<number | null>(null)
  let failed = $derived(!g.enacted && g.phase === 'discuss')
  let published = $derived(g.modes.publicLiberal && g.investigation)
  let minutes = $derived(g.enacted && g.policyHistory.at(-1)?.minutes)
  function who(id: string | null) {
    return room.players.find((p) => p.id === id)?.name ?? ''
  }

  function choose(index: number, confirmed = false) {
    if (!confirmed && needsConfirmation(g.role!, g.hand, index)) {
      request = index
      return
    }
    request = null
    void send({ type: g.phase === 'president' ? 'discard' : 'enact', index, confirmed })
  }
</script>

{#snippet hand(interactive: boolean)}
  <div class="cards">
    {#each g.hand as card, index}
      <button
        disabled={!interactive || $busy}
        onclick={() => choose(index)}
        aria-label={$t(
          g.phase === 'president'
            ? 'turn.discardCard'
            : g.phase === 'chancellor'
              ? 'turn.enactCard'
              : 'turn.peekCard',
          { policy: $policies[card], index: index + 1 },
        )}
      >
        <img src="{$art}{card}.png" alt={$policies[card]} />
      </button>
    {/each}
  </div>
{/snippet}
{#snippet heading(icon: string, title: string)}
  <h2><Icon name={icon} size={20} />{title}</h2>
{/snippet}
{#snippet powerHeading()}
  {#if g.power}
    <div class="event">
      <Icon name={symbols[g.power]} size={17} />
      {$t('turn.power', { count: g.policies.fascist, power: $powers[g.power] })}
    </div>
  {/if}
{/snippet}

<section class="turn" class:warn={failed || g.chaos} aria-live="polite">
  {#if minutes}<MinutesSummary {minutes} />{/if}
  {#if g.phase === 'reveal' || g.phase === 'countdown'}
    {@render heading('lucide:mail', $t('turn.viewingRoles'))}
  {:else if g.phase === 'first' || g.phase === 'nominate' || g.phase === 'power'}
    {#if g.phase === 'nominate' && g.round === 1 && g.firstPresident?.method === 'random'}
      <div class="event drawn">
        <Icon name="lucide:dices" size={17} />{$t('turn.draw', { name: who(g.firstPresident.id) })}
      </div>
    {/if}
    {#if g.phase === 'power'}{@render powerHeading()}{/if}
    {#if g.phase === 'power' && g.countersign?.refused}
      <p class="red">{president ? $t('turn.refusedPresident') : $t('turn.refused')}</p>
    {/if}
    {#if selecting && g.phase === 'first'}
      <p>{$t('turn.chooseFirst')}</p>
      <button class="veto" disabled={$busy} onclick={() => send({ type: 'randomFirst' })}>
        <Icon name="lucide:dices" size={21} />{$t('turn.randomFirst')}
      </button>
    {:else if selecting}
      <button class="choose" onclick={list}>
        {#if g.phase === 'nominate'}{$t('turn.chooseChancellor')}
        {:else if g.power === 'investigate'}{$t('turn.chooseInvestigate')}
        {:else if g.power === 'execute'}{$t('turn.chooseExecute')}
        {:else if g.power === 'special'}{$t('turn.chooseSpecial')}{/if}
        <Icon name="lucide:chevron-right" size={18} />
      </button>
      {#if g.modes.publicLiberal && g.power === 'investigate'}
        <p class="red">{$t('turn.publicInvestigation')}</p>
      {:else}
        <p>{$t('turn.tap')}</p>
      {/if}
    {:else}
      {@render heading(
        'lucide:hourglass',
        g.phase === 'first'
          ? $t('turn.waitingFirst')
          : g.phase === 'nominate'
            ? $t('turn.waitingNomination', { name: who(g.president) })
            : $t('turn.waitingTarget', { name: who(g.president) }),
      )}
    {/if}
  {:else if g.phase === 'vote'}
    <h2>
      <Icon name="lucide:vote" />
      {g.mine ? $t('turn.voted') : g.modes.secretBallot ? $t('turn.secretBallot') : $t('turn.ballot')}
      <small>{g.voteCount} / {room.count - g.dead.length}</small>
    </h2>
    {#if !g.mine && !dead}
      <Ballots />
    {:else}
      <p>{dead ? $t('turn.spectating') : $t('turn.waitingVotes')}</p>
    {/if}
  {:else if g.phase === 'president' || g.phase === 'chancellor'}
    {#if g.veto === 'denied'}<div class="event">{$t('turn.vetoDenied')}</div>{/if}
    {#if g.hand.length}
      {@render heading(
        'lucide:scroll-text',
        g.phase === 'president' ? $t('turn.chooseDiscard') : $t('turn.chooseEnact'),
      )}
      {@render hand(true)}
      {#if g.veto === 'available' && chancellor}
        <button disabled={$busy} class="veto" onclick={() => send({ type: 'veto' })}>
          <Icon name="boxicons:stamp" />{$t('turn.requestVeto')}
        </button>
      {/if}
    {:else}
      {@render heading(
        'lucide:landmark',
        g.phase === 'president'
          ? $t('turn.waitingDiscard', { name: who(g.president) })
          : $t('turn.waitingEnact', { name: who(g.chancellor) }),
      )}
      {#if g.tally}<p>{$t('turn.tally', { yes: g.tally.ja, no: g.tally.nein })}</p>{/if}
    {/if}
  {:else if g.phase === 'veto'}
    {@render heading('boxicons:stamp', $t('turn.vetoRequested', { name: who(g.chancellor) }))}
    {#if president}
      <p>{$t('turn.confirmVeto')}</p>
      <div class="actions">
        <button class="secondary" disabled={$busy} onclick={() => send({ type: 'resolve', accept: false })}>
          {$t('turn.reject')}
        </button>
        <button class="veto" disabled={$busy} onclick={() => send({ type: 'resolve', accept: true })}>
          {$t('turn.accept')}
        </button>
      </div>
    {:else}<p>{$t('turn.waitingVeto', { name: who(g.president) })}</p>{/if}
  {:else if g.phase === 'minutes'}
    <Minutes game={g} {me} />
  {:else if g.phase === 'countersign' && g.countersign}
    {@render powerHeading()}
    {#if chancellor}
      <h2>
        {$t('turn.signQuestion', {
          name: who(g.countersign.proposed),
          power: g.power ? $powers[g.power] : '',
        })}
      </h2>
      {#if g.power === 'investigate' && g.modes.publicLiberal}
        <p class="red">{$t('turn.signWarning')}</p>
      {/if}
      <div class="actions">
        {#if !g.countersign.refused}
          <button
            class="secondary"
            disabled={$busy}
            onclick={() => send({ type: 'countersign', approve: false })}
          >
            {$t('turn.refuseSign')}
          </button>
        {/if}
        <button class="primary" disabled={$busy} onclick={() => send({ type: 'countersign', approve: true })}>
          {$t('turn.sign')}
        </button>
      </div>
    {:else}
      {@render heading('lucide:hourglass', $t('turn.waitingSignature', { name: who(g.chancellor) }))}
      {#if president}<p>{$t('turn.target', { name: who(g.countersign.proposed) })}</p>{/if}
    {/if}
  {:else if g.phase === 'inspect'}
    {@render powerHeading()}
    {#if published}
      <h2>
        {published === 'liberal'
          ? $t('turn.publicLiberal', { name: who(g.target) })
          : $t('turn.publicFascist', { name: who(g.target) })}
      </h2>
      {#if president}<button class="primary" disabled={$busy} onclick={() => send({ type: 'ack' })}>
          {$t('turn.ack')}
        </button>{/if}
    {:else if president}
      {#if g.investigation}
        <h2>
          {g.investigation === 'liberal'
            ? $t('turn.liberal', { name: who(g.target) })
            : $t('turn.fascist', { name: who(g.target) })}
        </h2>
      {:else}
        {@render hand(false)}
      {/if}
      <button class="primary" disabled={$busy} onclick={() => send({ type: 'ack' })}>{$t('turn.ack')}</button>
    {:else}
      <h2>
        {g.target
          ? $t('turn.waitingInvestigation', { president: who(g.president), target: who(g.target) })
          : $t('turn.waitingPeek', { name: who(g.president) })}
      </h2>
    {/if}
  {:else if g.phase === 'discuss'}
    {#if failed || g.chaos}
      {@render heading(
        'lucide:circle-alert',
        g.chaos ? $t('turn.chaos') : g.veto === 'accepted' ? $t('turn.vetoAccepted') : $t('turn.failed'),
      )}
      {#if g.chaos && g.enacted}<p>{$t('turn.automatic', { policy: $policies[g.enacted] })}</p>
      {:else}<p>
          {3 - g.tracker === 1 ? $t('turn.oneFailure') : $t('turn.moreFailures', { count: 3 - g.tracker })}
        </p>{/if}
    {:else if g.enacted}
      <h2 class:red={g.enacted === 'fascist'} class:green={g.enacted === 'liberal'}>
        <Icon name="boxicons:check-circle-filled" size={21} />
        {$t('turn.discuss', { policy: $policies[g.enacted] })}
      </h2>
      {#if g.power}
        <p>
          {g.power === 'execute'
            ? $t('turn.executed', { name: who(g.target) })
            : g.power === 'special'
              ? $t('turn.special', { name: who(g.target) })
              : published
                ? published === 'liberal'
                  ? $t('turn.revealedLiberal', { name: who(g.target) })
                  : $t('turn.revealedFascist', { name: who(g.target) })
                : g.power === 'investigate'
                  ? $t('turn.investigated', { name: who(g.target) })
                  : $t('turn.peeked')}
        </p>
      {/if}
    {/if}
    {#if g.modes.inquiry && g.enacted && !g.chaos}
      <Inquiry game={g} players={room.players} {dead} />
    {/if}
    {#if host && !g.inquiry}
      <button class="primary" disabled={$busy} onclick={() => send({ type: 'next' })}>
        {$t('turn.next')}
        <Icon name="lucide:arrow-right" />
      </button>
    {/if}
  {/if}
</section>
{#if request !== null}
  <Modal title={$t('turn.confirm')} close={() => (request = null)}>
    <p class="mb-5 text-[17px] font-semibold">
      {#if g.phase === 'president'}{$t('turn.confirmDiscard', { policy: $policies[g.hand[request]] })}
      {:else}{$t('turn.confirmEnact', { policy: $policies[g.hand[request]] })}{/if}
    </p>
    <div class="actions">
      <button class="secondary" onclick={() => (request = null)}>{$t('turn.chooseAgain')}</button>
      <button class="primary" onclick={() => choose(request!, true)}>
        {g.phase === 'president' ? $t('turn.discard') : $t('turn.enact')}
      </button>
    </div>
  </Modal>
{/if}

<style>
  .turn {
    flex-shrink: 0;
    text-align: center;
    display: grid;
    width: 100%;
    gap: clamp(5px, 1.15dvh, 12px);
    min-height: 88px;
    align-content: center;
    justify-items: center;
    animation: pop-in 0.28s;
    padding-bottom: 4px;
  }
  .turn h2,
  .choose {
    display: flex;
    justify-content: center;
    gap: 7px;
    align-items: center;
    font-weight: 800;
    font-size: clamp(16px, 4.7vw, 20px);
  }
  .turn p {
    font-size: clamp(13px, 3.6vw, 15px);
    color: var(--muted);
    font-weight: 600;
  }
  .choose {
    background: var(--ink);
    color: var(--paper);
    padding: 12px 20px;
    border-radius: 12px;
    width: 100%;
  }
  .turn small {
    font-size: 14px;
    color: var(--muted);
    margin-left: 3px;
  }
  .event {
    display: flex;
    gap: 6px;
    align-items: center;
    justify-content: center;
    font-size: 14px;
    color: var(--fas);
    font-weight: 800;
    background: #f6dfce;
    border-radius: 6px;
    padding: 5px 13px;
  }
  .cards {
    display: flex;
    gap: 14px;
    justify-content: center;
  }
  .event.drawn {
    color: var(--ink);
    background: #ffd667;
  }
  .cards button {
    width: min(22vw, 9.5dvh, 88px);
    filter: drop-shadow(0 2px 1px #231c1740);
    transition: transform 0.18s;
  }
  .cards button:enabled:hover {
    transform: translateY(-4px);
  }
  .cards img {
    aspect-ratio: 314/482;
  }
  .actions {
    display: flex;
    width: 100%;
    gap: 10px;
  }
  .green {
    color: var(--teal);
  }
  .red,
  .turn p.red {
    color: var(--fas);
  }
  .warn {
    border-radius: 15px;
    background:
      repeating-linear-gradient(135deg, #fff1 0px 9px, transparent 9px 18px) top/100% 6px no-repeat,
      var(--fas);
    padding: 15px 12px 12px;
    animation: alarm 0.4s ease-out;
  }
  .warn h2,
  .warn p {
    color: var(--paper);
  }
  .warn .primary {
    min-height: 40px;
    background: var(--paper);
  }
  @keyframes alarm {
    from {
      opacity: 0.4;
      transform: scale(1.04);
    }
    to {
      transform: scale(1);
    }
  }
  @media (max-height: 675px) {
    .turn {
      min-height: 66px;
    }
    .turn h2,
    .choose {
      font-size: 15px;
    }
    .turn p {
      font-size: 12px;
    }
    .turn .event {
      font-size: 12px;
      padding: 3px 10px;
    }
    .warn {
      padding: 12px 8px 10px;
    }
    .turn :is(.primary, .secondary, .veto) {
      min-height: 38px;
    }
  }
  @media (orientation: landscape) and (max-height: 535px) {
    .cards button {
      width: min(10vw, 19dvh);
    }
  }
</style>
