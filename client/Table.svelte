<script lang="ts">
  import { t } from './i18n'
  import type { RoomView, Player, GameView } from '../shared/types'
  import { busy, clockOffset, send, covered } from './session'
  import { roles } from './labels'
  import { modes } from '../shared/modes'
  import BalanceModes from './BalanceModes.svelte'
  import Icon from './Icon.svelte'
  import PlayerName from './PlayerName.svelte'
  import Modal from './Modal.svelte'
  import Seats from './Seats.svelte'
  import Population from './Population.svelte'
  import Board from './Board.svelte'
  import Turn from './Turn.svelte'
  import Role from './Role.svelte'
  import Audit from './Audit.svelte'
  import Results from './Results.svelte'
  import Announcement from './Announcement.svelte'

  let { room, me }: { room: RoomView; me: Player } = $props()
  let host = $derived(me.id === room.host.id)
  let g = $derived(room.game)
  let acting = $derived(g?.president === me.id)
  let selecting = $derived(
    !!g && ((g.phase === 'first' && host) || ((g.phase === 'nominate' || g.phase === 'power') && acting)),
  )
  let modal = $state<
    'leave' | 'start' | 'list' | 'player' | 'kick' | 'target' | 'modes' | 'audit' | 'stop' | null
  >(null)
  let activeModes = $derived(modes.filter((m) => room.modes[m.key]))
  let selected = $state<Player | null>(null)
  let openRole = $state(false)
  let dealt = $state('')
  let seconds = $state(3)
  let key = $derived(g ? g.id + ':' + g.step : 'lobby')
  let prompt = $derived(
    g?.phase === 'first'
      ? $t('table.first')
      : g?.phase === 'nominate'
        ? $t('table.nominee')
        : g?.power === 'execute'
          ? $t('table.execution')
          : g?.power === 'investigate'
            ? $t('table.investigation')
            : $t('table.special'),
  )

  $effect(() => {
    const phase = key
    modal = null
    selected = null
    if (phase === 'lobby') {
      openRole = false
      dealt = ''
    }
  })
  $effect(() => {
    if (selected && !room.players.some((p) => p.id === selected?.id)) modal = null
  })
  $effect(() => {
    if (g?.phase === 'countdown') {
      const tick = () =>
        (seconds = Math.max(1, Math.min(3, Math.ceil((g!.deadline! - Date.now() - $clockOffset) / 1000))))
      tick()
      const timer = setInterval(tick, 65)
      return () => clearInterval(timer)
    }
    if (g?.phase === 'reveal' && g.id !== dealt) {
      dealt = g.id
      openRole = true
    }
  })
  $effect(() => {
    if ($covered) {
      openRole = false
      if (modal === 'audit') modal = null
    }
  })
  function close() {
    modal = null
  }
  function pick(player: Player) {
    selected = player
    modal = selecting ? 'target' : 'player'
  }
  function target(game: GameView, player: Player) {
    if (game.phase === 'power') {
      void send({ type: 'power', target: player.id, confirmed: true })
    } else if (game.phase === 'first' || game.phase === 'nominate') {
      void send({ type: game.phase, target: player.id })
    }
    close()
  }
</script>

<div class="page table-page">
  <header>
    {#if g}
      <button class="header-info" onclick={() => (modal = 'list')} aria-label={$t('table.roster')}>
        <span class="round">R{g.round}</span>
        <span class="truncate">{room.name}</span>
        <span class="count"><Icon name="lucide:users-round" size={15} />{room.count - g.dead.length}</span>
      </button>
      {#if g.phase === 'end'}
        <button class="envelope" onclick={() => (modal = 'list')}>
          <Icon name="lucide:users-round" size={18} />{$t('table.reveal')}
        </button>
      {:else}
        <button class="envelope" onclick={() => (openRole = true)} disabled={!g.role}>
          <Icon name="lucide:mail" size={20} />{$t('table.myRole')}
        </button>
      {/if}
    {:else}
      <button class="header-info" onclick={() => (modal = 'list')} aria-label={$t('table.roster')}>
        <Icon name="lucide:users-round" size={22} /><span class="truncate">{room.name}</span>
        <Icon name="lucide:chevron-right" size={17} />
      </button>
      <button class="icon-btn" onclick={() => (modal = 'leave')} aria-label={$t('table.leaveRoom')}>
        <Icon name="lucide:log-out" />
      </button>
    {/if}
  </header>

  <Seats {room} {me} {selecting} {pick}>
    {#if g}
      <Board game={g} players={room.players} />
    {:else}
      <div class="lobby-center">
        <Population n={room.count} />
        <button class="modes" class:enabled={activeModes.length > 0} onclick={() => (modal = 'modes')}>
          <Icon name="lucide:flask-conical" size={15} />{$t('table.modes')}
          {#if activeModes.length}<b>{activeModes.length}</b>{/if}
        </button>
      </div>
    {/if}
  </Seats>

  {#if g?.phase === 'end'}
    <Results game={g} {host} />
  {:else if g}
    <Announcement game={g} players={room.players} />
    {#key key}
      <Turn game={g} {room} {me} {selecting} list={() => (modal = 'list')} />
    {/key}
  {:else}
    <div class="lobby-footer">
      {#if host}
        <p><Icon name="lucide:pointer" size={17} />{$t('table.reorder')}</p>
        <button class="primary" disabled={$busy || room.count < 5} onclick={() => (modal = 'start')}>
          <Icon name="lucide:play" size={18} />{$t('table.start')}
        </button>
      {:else}
        <p><Icon name="lucide:hourglass" size={18} />{$t('table.waitForHost')}</p>
      {/if}
    </div>
  {/if}
</div>

{#if g?.phase === 'countdown'}
  <div class="countdown" aria-live="assertive">
    <p>{$t('table.countdown')}</p>
    {#key seconds}<strong>{seconds}</strong>{/key}
  </div>
{:else if g?.role && openRole && g.phase !== 'end'}
  <Role
    game={g}
    players={room.players}
    end={() => (openRole = false)}
    audit={() => {
      openRole = false
      modal = 'audit'
    }}
  />
{/if}

{#if modal === 'audit' && g?.audit}
  <Audit game={g} players={room.players} {close} />
{:else if modal === 'modes' && !g}
  <BalanceModes settings={room.modes} {host} {close} />
{:else if modal === 'start' || modal === 'leave'}
  {@const start = modal === 'start'}
  <Modal title={start ? $t('table.start') : host ? $t('table.closeRoom') : $t('table.leaveRoom')} {close}>
    <p class="mb-6 font-semibold">
      {#if start}{$t('table.startPrompt', { count: room.count })}
        {#each activeModes as mode}<span class="block mt-2 text-sm text-[var(--teal)]">
            {$t('table.modeEnabled', { mode: $t('mode.' + mode.key + '.title') })}
          </span>{/each}
      {:else if host}{$t('table.closePrompt')}
      {:else}{$t('table.leavePrompt')}{/if}
    </p>
    <div class="flex gap-3">
      <button class="secondary" onclick={close}>{$t('table.cancel')}</button>
      <button
        class={start ? 'primary' : 'danger'}
        disabled={$busy}
        onclick={() => {
          void send({ type: start ? 'start' : 'leave' })
          close()
        }}
      >
        {start ? $t('table.startConfirm') : host ? $t('table.closeRoom') : $t('table.leave')}
      </button>
    </div>
  </Modal>
{:else if modal === 'stop' && host && g && g.phase !== 'end'}
  <Modal title={$t('table.stopPrompt')} close={() => (modal = 'list')}>
    <p class="mb-5 font-semibold">{$t('table.stopWarning')}</p>
    <div class="flex gap-3">
      <button class="secondary" onclick={() => (modal = 'list')}>{$t('table.cancel')}</button>
      <button class="danger" disabled={$busy} onclick={() => send({ type: 'reset', confirmed: true })}>
        {$t('table.stop')}
      </button>
    </div>
  </Modal>
{:else if modal === 'list'}
  <Modal
    title={g?.phase === 'end'
      ? $t('table.reveal')
      : selecting
        ? $t('table.choose', { target: prompt })
        : $t('table.players', { count: room.count })}
    {close}
  >
    {#if g?.firstPresident?.method === 'random'}
      <p class="mb-2 flex items-center gap-2 rounded-lg bg-[#ffd667] p-2 text-sm font-bold">
        <Icon name="lucide:dices" size={17} />{$t('table.draw', {
          name: room.players.find((p) => p.id === g?.firstPresident?.id)?.name ?? '',
        })}
      </p>
    {/if}
    {#if g?.modes.secretBallot && g.tally && g.phase !== 'end'}
      <p class="mb-2 text-sm font-semibold">
        {$t('table.secretTally', { yes: g.tally.ja, no: g.tally.nein })}
      </p>
    {/if}
    {#if g?.publicInvestigations.length}
      <div class="mb-2 rounded-lg bg-[#f2ebd8] p-3 text-sm font-semibold">
        <b>{$t('table.publicRecord')}</b>
        {#each g.publicInvestigations as record}
          <p>
            R{record.round} · {room.players.find((p) => p.id === record.target)?.name} · {record.party ===
            'liberal'
              ? $t('table.liberal')
              : $t('table.fascist')}
          </p>
        {/each}
      </div>
    {/if}
    <div class="roster">
      {#each room.players as player, index (player.id)}
        <button
          class="row"
          disabled={!!g && (!selecting || !g.eligible.includes(player.id))}
          class:unavailable={selecting && !g?.eligible.includes(player.id)}
          onclick={() => pick(player)}
        >
          <span class="muted">{index + 1}</span>
          <span class="mr-auto min-w-0"><PlayerName {player} self={player.id === me.id} /></span>
          {#if room.host.id === player.id}<Icon name="boxicons:crown-filled" size={17} />{/if}
          {#if g?.dead.includes(player.id)}<Icon name="lucide:skull" size={16} />{/if}
          {#if g?.phase === 'end'}
            <strong
              class="shrink-0"
              style:color={g.roles[player.id] === 'liberal' ? 'var(--teal)' : 'var(--fas)'}
            >
              {g.auditor === player.id ? $t('seats.auditor') : $roles[g.roles[player.id]]}
            </strong>
          {:else}
            {#if g?.president === player.id}{$t('seats.president')}{:else if g?.chancellor === player.id}{$t(
                'seats.chancellor',
              )}{/if}
            {#if g?.votes[player.id]}<img
                src="./art/{g.votes[player.id]}.png"
                alt={g.votes[player.id] === 'ja' ? $t('seats.yes') : $t('seats.no')}
                width="37"
              />{/if}
          {/if}
          {#if !g || selecting}<Icon name="lucide:chevron-right" size={15} />{/if}
        </button>
      {/each}
    </div>
    {#if host && g && g.phase !== 'end'}
      <button class="danger mt-4" disabled={$busy} onclick={() => (modal = 'stop')}>
        {$t('table.stopAndReveal')}
      </button>
    {/if}
  </Modal>
{:else if modal === 'target' && g && selected}
  <Modal title={$t('table.confirmTarget', { target: prompt })} {close}>
    {#if g.countersign}<p class="mb-2 font-bold">{$t('table.countersign')}</p>{/if}
    {#if g.modes.publicLiberal && g.power === 'investigate'}
      <p class="mb-2 font-bold text-[var(--fas)]">{$t('table.investigationWarning')}</p>
      <p class="mb-6 text-lg">
        {#if g.allies.some((a) => a.id === selected?.id)}
          {$t('table.investigateAlly', { name: selected.name })}
        {:else}
          {$t('table.investigatePublicly', { name: selected.name })}
        {/if}
      </p>
    {:else}
      <p class="mb-6 text-lg">
        {$t(
          g.power === 'execute'
            ? 'table.executePrompt'
            : g.power === 'investigate'
              ? 'table.investigatePrompt'
              : 'table.selectPrompt',
          { name: selected.name },
        )}
      </p>
    {/if}
    <div class="flex gap-3">
      <button class="secondary" onclick={close}>{$t('table.cancel')}</button>
      <button
        class={g.power === 'execute' ? 'danger' : 'primary'}
        disabled={$busy}
        onclick={() => target(g!, selected!)}
      >
        {$t('table.confirm')}
      </button>
    </div>
  </Modal>
{:else if modal === 'player' && selected}
  <Modal title={selected.name} {close}>
    <p class="muted font-semibold">
      {$t('table.seat', {
        number: room.players.findIndex((p) => p.id === selected?.id) + 1,
      })}{#if selected.id === room.host.id}
        · {$t('seats.host')}{/if}{#if selected.id === me.id}
        · {$t('seats.self')}{/if}
    </p>
    {#if host && selected.id !== me.id}
      <button class="danger mt-5" onclick={() => (modal = 'kick')}>
        <Icon name="lucide:user-round-minus" />{$t('table.kick')}
      </button>
    {/if}
  </Modal>
{:else if modal === 'kick' && selected}
  <Modal title={$t('table.kickTitle')} {close}>
    <p class="mb-6">{$t('table.kickPrompt', { name: selected.name })}</p>
    <div class="flex gap-3">
      <button class="secondary" onclick={close}>{$t('table.cancel')}</button>
      <button
        class="danger"
        disabled={$busy}
        onclick={() => {
          close()
          void send({ type: 'kick', target: selected!.id })
        }}
      >
        {$t('table.kickConfirm')}
      </button>
    </div>
  </Modal>
{/if}

<style>
  .table-page {
    gap: clamp(11px, 2.2dvh, 26px);
    padding-inline: clamp(10px, 3.25vw, 19px);
  }
  .lobby-center {
    display: grid;
    justify-items: center;
    gap: clamp(8px, 5cqh, 24px);
  }
  .modes {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    padding: 0 9px;
    min-height: 39px;
    border: 1px solid #fff7d659;
    border-radius: 10px;
    font-size: clamp(12px, 6.7cqw, 15px);
    color: var(--cream);
  }
  .modes.enabled {
    background: var(--cream);
    color: var(--ink);
  }
  .modes b {
    color: var(--teal);
  }
  header,
  .header-info,
  .count,
  .envelope,
  .lobby-footer p {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  header {
    flex-shrink: 0;
    justify-content: space-between;
    padding: 0 3px;
  }
  .header-info {
    min-width: 0;
    font-size: 19px;
    font-weight: 850;
    height: 43px;
  }
  .round,
  .count {
    flex-shrink: 0;
    white-space: nowrap;
  }
  .count {
    color: var(--muted);
    font-size: 14px;
    gap: 4px;
  }
  .round {
    padding: 5px 9px;
    font-size: 14px;
    color: var(--paper);
    background: var(--ink);
    border-radius: 8px;
  }
  .envelope {
    background: #f2ebd8;
    border: 1px solid var(--line);
    padding: 9px 12px;
    border-radius: 12px;
    font-size: 14px;
    flex-shrink: 0;
  }
  .lobby-footer {
    display: grid;
    justify-items: center;
    align-content: center;
    gap: 16px;
    min-height: 78px;
    padding: 0 4px 5px;
  }
  .lobby-footer p {
    font-weight: 600;
    font-size: clamp(13px, 3.8vw, 15px);
    color: var(--muted);
  }
  .countdown {
    position: fixed;
    inset: 0;
    z-index: 30;
    background: var(--ink);
    color: var(--cream);
    display: grid;
    justify-content: center;
    align-content: center;
    text-align: center;
    gap: 18px;
  }
  .countdown p {
    font-size: 18px;
    font-weight: 650;
  }
  .countdown strong {
    line-height: 1;
    color: var(--orange);
    font-size: min(42vw, 180px);
    font-weight: 950;
    animation: count 0.96s cubic-bezier(0.2, 0.85, 0.45, 1);
  }
  @keyframes count {
    from {
      transform: scale(1.45);
      opacity: 0;
    }
    33% {
      opacity: 1;
    }
    to {
      transform: scale(0.85);
    }
  }
  .roster {
    max-height: 64dvh;
    overflow: auto;
  }
  .row {
    padding: 12px 2px;
    display: flex;
    align-items: center;
    width: 100%;
    gap: 10px;
    font-size: 15px;
    border-bottom: 1px solid var(--line);
  }
  .unavailable {
    opacity: 0.42;
  }
  @media (max-height: 680px) {
    .table-page {
      gap: 9px;
    }
    .header-info {
      font-size: 16px;
      height: 37px;
    }
    .envelope {
      padding: 7px 10px;
    }
    .lobby-footer {
      gap: 10px;
    }
  }
  @media (orientation: landscape) and (max-height: 535px) {
    .table-page {
      width: min(940px, 100%);
      display: grid;
      gap: 10px 18px;
      grid-template-columns: minmax(0, 1fr) minmax(220px, 40%);
      padding-inline: max(10px, env(safe-area-inset-left)) max(10px, env(safe-area-inset-right));
      grid-template-rows: auto minmax(0, 1fr);
    }
    header {
      grid-column: 2;
    }
    .header-info {
      gap: 6px;
    }
    .lobby-footer {
      grid-column: 2;
    }
    .count {
      display: none;
    }
  }
</style>
