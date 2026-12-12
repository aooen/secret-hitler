<script lang="ts">
  import { onDestroy, type Snippet } from 'svelte'
  import type { Player, RoomView } from '../shared/types'
  import { send, busy, covered } from './session'
  import { roles } from './labels'
  import Icon from './Icon.svelte'
  import PlayerName from './PlayerName.svelte'
  let {
    room,
    me,
    selecting,
    pick,
    children,
  }: {
    room: RoomView
    me: Player
    selecting: boolean
    pick: (p: Player) => void
    children: Snippet
  } = $props()

  let game = $derived(room.game)
  const shortRoles = { liberal: '자유', fascist: '파시', hitler: '히틀' }
  // Only use the server's viewer-specific allies and published party results.
  let known = $derived.by(() => {
    // This temporary map is rebuilt in full by the derived expression.
    // eslint-disable-next-line svelte/prefer-svelte-reactivity
    const badges = new Map<string, keyof typeof shortRoles>()
    if (game?.role && game.phase !== 'end') {
      for (const entry of game.publicInvestigations) badges.set(entry.target, entry.party)
      for (const ally of game.allies) badges.set(ally.id, ally.role)
    }
    return badges
  })
  let manage = $derived(!game && me.id === room.host.id)
  let area: HTMLDivElement
  let positions = $derived(seats(room.count, game ? room.players.findIndex((p) => p.id === me.id) : -1))
  let drag = $state<{ from: number; to: number; x: number; y: number; version: number } | null>(null)
  let hold: ReturnType<typeof setTimeout> | undefined
  let pointer = -1
  let moved = false
  let startX = 0,
    startY = 0

  function seats(n: number, viewer: number) {
    // Keep the lobby order intact for dragging. In play, reserve an odd
    // number of bottom seats and rotate only their screen coordinates.
    const bottom = n >= 14 ? 3 : 1
    const top = n % 2 ? 2 : n >= 10 ? 3 : 1
    const sideCount = (n - top - bottom) / 2
    const center = top + sideCount + Math.floor(bottom / 2)
    // From the upper right, walk counterclockwise around the four edges.
    const counts =
      viewer >= 0
        ? [top, sideCount, bottom, sideCount]
        : [
            [0, 0, 0, 0],
            [1, 0, 0, 0],
            [1, 0, 1, 0],
            [1, 1, 0, 1],
            [1, 1, 1, 1],
            [1, 2, 1, 1],
            [1, 2, 1, 2],
            [2, 2, 1, 2],
            [2, 2, 2, 2],
            [2, 3, 1, 3],
            [2, 3, 2, 3],
            [2, 4, 1, 4],
            [2, 4, 2, 4],
            [2, 5, 1, 5],
            [2, 5, 2, 5],
            [3, 5, 2, 5],
            [3, 5, 3, 5],
          ][n]
    const points = counts.flatMap((count, side) =>
      Array.from({ length: count }, (_, i) => {
        const pos = i - (count - 1) / 2
        const step = count === 2 ? 33 : 26
        const y = pos * Math.min(29, 75 / count)
        if (side === 0) return { x: 50 - pos * step, y: 7 }
        if (side === 1) return { x: 10, y: 50 + y }
        if (side === 2) return { x: 50 + pos * step, y: 93 }
        return { x: 90, y: 50 - y }
      }),
    )
    return viewer < 0 ? points : points.map((_, i) => points[(i + center - viewer + n) % n])
  }

  function start(e: PointerEvent, index: number) {
    moved = false
    if (!manage || !e.isPrimary || e.button !== 0 || $busy) return
    cancel()
    pointer = e.pointerId
    startX = e.clientX
    startY = e.clientY
    const version = room.version
    ;(e.currentTarget as HTMLElement).setPointerCapture(pointer)
    hold = setTimeout(() => {
      if (version !== room.version) return
      moved = true
      drag = { from: index, to: index, x: 0, y: 0, version }
    }, 380)
  }
  function move(e: PointerEvent) {
    if (pointer !== e.pointerId) return
    const x = e.clientX - startX,
      y = e.clientY - startY
    if (!drag) {
      if (Math.hypot(x, y) > 12) {
        cancel()
        moved = true
      }
      return
    }
    const rect = area.getBoundingClientRect()
    const dist = positions.map((s) =>
      Math.hypot(
        rect.left + (rect.width * s.x) / 100 - e.clientX,
        rect.top + (rect.height * s.y) / 100 - e.clientY,
      ),
    )
    const closest = Math.min(...dist)
    const to = closest < Math.min(88, rect.width * 0.23) ? dist.indexOf(closest) : drag.from
    drag = { ...drag, x, y, to }
  }
  function release(e: PointerEvent) {
    if (pointer !== e.pointerId) return
    if (drag && manage && drag.from !== drag.to && drag.version === room.version) {
      const order = room.players.map((p) => p.id)
      const { from, to } = drag
      ;[order[from], order[to]] = [order[to], order[from]]
      void send({ type: 'reorder', order })
    }
    cancel()
  }
  function cancel() {
    clearTimeout(hold)
    pointer = -1
    drag = null
  }
  onDestroy(cancel)
  $effect(() => {
    if ($covered || (drag && room.version !== drag.version)) cancel()
  })
</script>

<div class="stage" class:dense={room.count >= 11} bind:this={area}>
  <div class="felt">
    <div class="inset"></div>
  </div>
  <div class="center">{@render children()}</div>
  {#each room.players as player, i (player.id)}
    {@const host = player.id === room.host.id}
    {@const self = player.id === me.id}
    {@const dead = game?.dead.includes(player.id)}
    {@const president = game?.president === player.id}
    {@const chancellor = game?.chancellor === player.id}
    {@const selectable = selecting && game?.eligible.includes(player.id)}
    {@const voted = game?.phase === 'vote' && game.voted.includes(player.id)}
    {@const vote = game?.votes[player.id]}
    {@const role = game?.phase === 'end' ? game.roles[player.id] : null}
    {@const badge = known.get(player.id)}
    {@const title = role && (game?.auditor === player.id ? '감찰관' : roles[role])}
    {@const held = drag?.from === i}
    {@const target = drag?.to === i && !held}
    <button
      class="seat"
      class:self
      class:dead
      class:held
      class:target
      class:selectable
      aria-describedby={badge ? 'badge-' + player.id : undefined}
      class:faded={selecting && !selectable}
      class:manage
      aria-label={[
        player.name,
        player.isAI && 'AI',
        self && '나',
        host && '방장',
        dead && '탈락',
        title || (president ? '대통령' : chancellor ? '수상' : ''),
        !role && vote && (vote === 'ja' ? '찬성' : '반대'),
      ]
        .filter(Boolean)
        .join(' · ')}
      style:left={positions[i].x + '%'}
      style:top={positions[i].y + '%'}
      style:--dx={(held ? drag!.x : 0) + 'px'}
      style:--dy={(held ? drag!.y : 0) + 'px'}
      disabled={!!game && (!selectable || $busy)}
      onpointerdown={(e) => start(e, i)}
      onpointermove={move}
      onpointerup={release}
      onpointercancel={cancel}
      oncontextmenu={(e) => e.preventDefault()}
      onclick={(e) => {
        if (!moved || e.detail === 0) pick(player)
        moved = false
      }}
    >
      <span class="avatar" class:badges={!!(role || president || chancellor || vote)} class:known={!!badge}>
        {#if role}
          <span class="role {role}">{title}</span>
        {:else if president || chancellor || vote}
          {#if vote}<img
              class="ballot"
              class:withSign={president || chancellor}
              src="./art/{vote}.png"
              alt={vote === 'ja' ? '찬성' : '반대'}
            />{/if}
          {#if president || chancellor}
            <span class="sign" class:president>{president ? '대통령' : '수상'}</span>
          {/if}
        {:else if dead}
          <Icon name="lucide:skull" size={17} />
        {:else}
          {[...player.name][0]}
        {/if}
        {#if host && !game}<i class="host"><Icon name="boxicons:crown-filled" size={16} /></i>{/if}
        {#if voted}<i class="voted"><Icon name="lucide:check" size={13} /></i>{/if}
        {#if badge}<i id={'badge-' + player.id} class="affiliation {badge}">{shortRoles[badge]}</i>{/if}
      </span>
      <span class="name"><PlayerName {player} compact /></span>
    </button>
  {/each}
</div>

<style>
  .stage {
    --diameter: min(11.5cqw, 9cqh, 52px);
    position: relative;
    flex: 1;
    min-height: 0;
    align-self: center;
    width: min(100%, 67dvh, 500px);
    container-type: size;
  }
  .dense {
    --diameter: min(10.5cqw, 7cqh, 44px);
  }
  .felt {
    position: absolute;
    inset: 6.7% 9.4%;
    background: radial-gradient(ellipse at 40% 42%, #434741, var(--dark) 68%, #2b2c2a);
    border-radius: 23% / 15%;
    box-shadow:
      inset 0 0 0 2px #242522,
      0 5px #222320,
      0 10px 20px #39290726;
  }
  .felt::before {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
    opacity: 0.17;
    background: url('./grain.svg');
  }
  .inset {
    position: absolute;
    inset: 9px;
    border: 1px solid #dbce9f70;
    outline: 1px solid #dbce9f40;
    outline-offset: -4px;
    border-radius: inherit;
  }
  .center {
    position: absolute;
    inset: 17% 21.5%;
    display: grid;
    place-items: center;
    color: var(--paper);
    container-type: size;
  }
  .seat {
    position: absolute;
    width: 21%;
    transform: translate(-50%, -50%) translate(var(--dx), var(--dy));
    font-size: clamp(11px, min(3.55cqw, 2.6cqh), 15px);
    line-height: 1.18;
    display: flex;
    align-items: center;
    flex-direction: column;
    transition:
      left 0.3s,
      top 0.3s,
      opacity 0.2s,
      transform 0.2s;
    -webkit-touch-callout: none;
  }
  .seat.manage {
    touch-action: none;
    cursor: grab;
  }
  .avatar {
    position: relative;
    display: grid;
    place-items: center;
    flex-shrink: 0;
    width: var(--diameter);
    height: var(--diameter);
    border-radius: 50%;
    border: 2px solid var(--ink);
    background: #f3e8cb;
    font-weight: 900;
    font-size: calc(var(--diameter) * 0.47);
    box-shadow: 0 2px #262920;
    color: var(--ink);
  }
  .self .avatar {
    background: var(--orange);
  }
  .avatar i {
    position: absolute;
    display: grid;
    place-items: center;
    font-style: normal;
  }
  .voted {
    right: -8px;
    bottom: 0;
    height: 17px;
    width: 17px;
    border-radius: 50%;
    background: var(--teal);
    color: var(--paper);
    box-shadow: 0 0 0 1px var(--paper);
  }
  .host {
    left: -6px;
    top: -6px;
    color: var(--orange);
    filter: drop-shadow(0 1px 0 var(--ink)) drop-shadow(0 -1px 0 var(--ink));
  }
  .name {
    margin-top: 3px;
    max-width: 100%;
    padding: 1px 5px;
    font-weight: 800;
    border-radius: 5px;
    background: var(--paper);
  }
  .self .name {
    background: #ffbf83;
  }
  .seat .badges {
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 1px;
    border: 0;
    background: none;
    box-shadow: none;
    font-size: inherit;
    width: 100%;
  }
  .badges .voted {
    right: 0;
  }
  .badges .role {
    margin-top: auto;
  }
  .sign,
  .role {
    background: var(--orange);
    color: #271c0c;
    border: 1px solid #342519;
    border-radius: 4px;
    padding: 2px 5px;
    font-weight: 850;
    white-space: nowrap;
    box-shadow: 0 1px var(--ink);
  }
  .president {
    background: #72cec1;
    color: #113a33;
  }
  .ballot {
    height: 90%;
    width: auto;
    border-radius: 2px;
    outline: 1px solid #fbf7eaa6;
  }
  .ballot.withSign {
    height: 62%;
  }
  .ballot + .sign {
    font-size: 0.91em;
    padding: 0 4px;
  }
  .role {
    background: var(--fas);
    color: white;
    border-color: var(--cream);
    padding: 3px 5px;
  }
  .role.liberal {
    background: var(--teal);
  }
  .role.hitler {
    background: var(--ink);
    color: #ffbd82;
    border-color: var(--orange);
  }
  .affiliation {
    bottom: -2px;
    left: calc(50% + min(var(--diameter) * 0.24, 10px, 9.5cqw - 2em - 6px));
    color: white;
    background: var(--fas);
    border-radius: 4px;
    padding: 2px 3px;
    font-size: clamp(9px, 2.6cqw, 11px);
    line-height: 1;
    font-weight: 800;
    white-space: nowrap;
    box-shadow: 0 0 0 1px var(--paper);
  }
  .affiliation.liberal {
    background: var(--teal);
  }
  .affiliation.hitler {
    background: var(--ink);
    color: #ffbd82;
  }
  .known .voted {
    top: -8px;
    bottom: auto;
  }
  .known.badges {
    padding-right: 22px;
  }
  .known.badges .affiliation {
    left: auto;
    right: 0;
  }
  .known .sign {
    font-size: clamp(9px, 2.8cqw, 12px);
    padding: 1px 2px;
  }
  .held {
    cursor: grabbing;
    transition: none;
    transform: translate(-50%, -50%) translate(var(--dx), var(--dy)) scale(1.24) rotate(-4deg);
    filter: drop-shadow(0 8px 4px #0004);
    z-index: 5;
  }
  .target .avatar,
  .held .avatar,
  .selectable .avatar {
    outline: 3px solid var(--orange);
    outline-offset: 2px;
  }
  .target .avatar {
    background: var(--orange);
  }
  .selectable .avatar {
    animation: pulse 1.8s ease-in-out infinite;
  }
  .dead .avatar:not(.badges) {
    background: #bebbae;
  }
  .dead .name {
    text-decoration: line-through;
  }
  .faded {
    filter: grayscale(1) brightness(0.84);
  }
  @media (orientation: landscape) and (max-height: 535px) {
    .stage {
      grid-row: 1/3;
      grid-column: 1;
      height: 100%;
      width: min(100%, 100dvh);
      justify-self: center;
    }
  }
  @keyframes pulse {
    50% {
      outline-color: #ffbf69;
      outline-offset: 3px;
    }
  }
  @container (max-height:480px) {
    .dense .seat {
      --diameter: min(7cqh, 31px);
      font-size: 11px;
    }
    .name {
      padding: 0 3px;
      margin-top: 2px;
    }
    .seat .badges {
      flex-direction: row;
      gap: 2px;
    }
    .badges .voted {
      bottom: 45%;
    }
    .ballot.withSign {
      height: min(90%, 5.8cqw);
    }
    .known.badges {
      gap: 1px;
      padding-right: 20px;
    }
    .affiliation {
      padding: 2px 1px;
      font-size: 9px;
    }
    .known .sign {
      font-size: 9px;
      padding: 1px;
    }
    .known .ballot.withSign {
      height: min(85%, 4.6cqw);
    }
    .ballot + .sign {
      font-size: clamp(9px, 3cqw, 12px);
      padding: 1px 2px;
    }
    .voted {
      height: 14px;
      width: 14px;
    }
  }
  @container (max-height:337px) {
    .dense .seat {
      --diameter: 18px;
      font-size: 10px;
    }
    .role {
      padding: 1px 4px;
    }
    .dense .name {
      margin-top: 1px;
    }
  }
</style>
