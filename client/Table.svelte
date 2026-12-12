<script lang="ts">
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
      ? '첫 대통령'
      : g?.phase === 'nominate'
        ? '수상 후보'
        : g?.power === 'execute'
          ? '처형 대상'
          : g?.power === 'investigate'
            ? '조사 대상'
            : '특별 선거 대통령',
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
      <button class="header-info" onclick={() => (modal = 'list')} aria-label="참가자 목록">
        <span class="round">R{g.round}</span>
        <span class="truncate">{room.name}</span>
        <span class="count"><Icon name="lucide:users-round" size={15} />{room.count - g.dead.length}</span>
      </button>
      {#if g.phase === 'end'}
        <button class="envelope" onclick={() => (modal = 'list')}>
          <Icon name="lucide:users-round" size={18} />역할 공개
        </button>
      {:else}
        <button class="envelope" onclick={() => (openRole = true)} disabled={!g.role}>
          <Icon name="lucide:mail" size={20} />내 역할
        </button>
      {/if}
    {:else}
      <button class="header-info" onclick={() => (modal = 'list')} aria-label="참가자 목록">
        <Icon name="lucide:users-round" size={22} /><span class="truncate">{room.name}</span>
        <Icon name="lucide:chevron-right" size={17} />
      </button>
      <button class="icon-btn" onclick={() => (modal = 'leave')} aria-label="방 나가기">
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
          <Icon name="lucide:flask-conical" size={15} />실험적 밸런스 패치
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
        <p><Icon name="lucide:pointer" size={17} />자리를 길게 눌러 끌면 위치가 바뀌어요</p>
        <button class="primary" disabled={$busy || room.count < 5} onclick={() => (modal = 'start')}>
          <Icon name="lucide:play" size={18} />게임 시작
        </button>
      {:else}
        <p><Icon name="lucide:hourglass" size={18} />방장의 게임 시작을 기다리고 있어요</p>
      {/if}
    </div>
  {/if}
</div>

{#if g?.phase === 'countdown'}
  <div class="countdown" aria-live="assertive">
    <p>잠시 후 비밀 역할이 공개됩니다</p>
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
  <Modal title={start ? '게임 시작' : host ? '방 닫기' : '방 나가기'} {close}>
    <p class="mb-6 font-semibold">
      {#if start}{room.count}명으로 게임을 시작할까요?
        {#each activeModes as mode}<span class="block mt-2 text-sm text-[var(--teal)]">
            {mode.title} 적용
          </span>{/each}
      {:else if host}방장이 나가면 방이 닫히고 모든 참가자가 방 목록으로 돌아갑니다. 방을 닫을까요?
      {:else}대기실에서 나갈까요?{/if}
    </p>
    <div class="flex gap-3">
      <button class="secondary" onclick={close}>취소</button>
      <button
        class={start ? 'primary' : 'danger'}
        disabled={$busy}
        onclick={() => {
          void send({ type: start ? 'start' : 'leave' })
          close()
        }}
      >
        {start ? '시작하기' : host ? '방 닫기' : '나가기'}
      </button>
    </div>
  </Modal>
{:else if modal === 'stop' && host && g && g.phase !== 'end'}
  <Modal title="게임을 끝낼까요?" close={() => (modal = 'list')}>
    <p class="mb-5 font-semibold">
      승패 없이 이번 판을 끝내고 모두의 역할을 공개합니다. 공개 후에는 이어서 할 수 없어요.
    </p>
    <div class="flex gap-3">
      <button class="secondary" onclick={() => (modal = 'list')}>취소</button>
      <button class="danger" disabled={$busy} onclick={() => send({ type: 'reset', confirmed: true })}>
        게임 끝내기
      </button>
    </div>
  </Modal>
{:else if modal === 'list'}
  <Modal
    title={g?.phase === 'end' ? '역할 공개' : selecting ? prompt + ' 선택' : '참가자 ' + room.count + '명'}
    {close}
  >
    {#if g?.firstPresident?.method === 'random'}
      <p class="mb-2 flex items-center gap-2 rounded-lg bg-[#ffd667] p-2 text-sm font-bold">
        <Icon name="lucide:dices" size={17} />첫 대통령 랜덤 추첨 · {room.players.find(
          (p) => p.id === g?.firstPresident?.id,
        )?.name}
      </p>
    {/if}
    {#if g?.modes.secretBallot && g.tally && g.phase !== 'end'}
      <p class="mb-2 text-sm font-semibold">비밀 투표 · 찬성 {g.tally.ja}표 · 반대 {g.tally.nein}표</p>
    {/if}
    {#if g?.publicInvestigations.length}
      <div class="mb-2 rounded-lg bg-[#f2ebd8] p-3 text-sm font-semibold">
        <b>공개 조사 기록</b>
        {#each g.publicInvestigations as record}
          <p>
            R{record.round} · {room.players.find((p) => p.id === record.target)?.name} · {record.party ===
            'liberal'
              ? '자유당'
              : '파시스트'} 소속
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
              {g.auditor === player.id ? '감찰관' : roles[g.roles[player.id]]}
            </strong>
          {:else}
            {#if g?.president === player.id}대통령{:else if g?.chancellor === player.id}수상{/if}
            {#if g?.votes[player.id]}<img
                src="./art/{g.votes[player.id]}.png"
                alt={g.votes[player.id]}
                width="37"
              />{/if}
          {/if}
          {#if !g || selecting}<Icon name="lucide:chevron-right" size={15} />{/if}
        </button>
      {/each}
    </div>
    {#if host && g && g.phase !== 'end'}
      <button class="danger mt-4" disabled={$busy} onclick={() => (modal = 'stop')}>
        게임 끝내고 역할 공개
      </button>
    {/if}
  </Modal>
{:else if modal === 'target' && g && selected}
  <Modal title={prompt + ' 확인'} {close}>
    {#if g.countersign}<p class="mb-2 font-bold">수상이 서명해야 명령이 집행됩니다.</p>{/if}
    {#if g.modes.publicLiberal && g.power === 'investigate'}
      <p class="mb-2 font-bold text-[var(--fas)]">퍼블릭 리버럴 모드 · 조사 결과 전체 공개</p>
      <p class="mb-6 text-lg">
        {#if g.allies.some((a) => a.id === selected?.id)}
          동료 <b>{selected.name}</b> 님이 파시스트 소속이라는 사실이 모두에게 공개됩니다. 정말 조사할까요?
        {:else}
          <b>{selected.name}</b> 님의 소속 정당이 모두에게 공개됩니다. 조사할까요?
        {/if}
      </p>
    {:else}
      <p class="mb-6 text-lg">
        <b>{selected.name}</b> 님을 {g.power === 'execute'
          ? '처형'
          : g.power === 'investigate'
            ? '조사'
            : '지목'}할까요?
      </p>
    {/if}
    <div class="flex gap-3">
      <button class="secondary" onclick={close}>취소</button>
      <button
        class={g.power === 'execute' ? 'danger' : 'primary'}
        disabled={$busy}
        onclick={() => target(g!, selected!)}
      >
        확인
      </button>
    </div>
  </Modal>
{:else if modal === 'player' && selected}
  <Modal title={selected.name} {close}>
    <p class="muted font-semibold">
      {room.players.findIndex((p) => p.id === selected?.id) + 1}번 자리{selected.id === room.host.id
        ? ' · 방장'
        : ''}{selected.id === me.id ? ' · 나' : ''}
    </p>
    {#if host && selected.id !== me.id}
      <button class="danger mt-5" onclick={() => (modal = 'kick')}>
        <Icon name="lucide:user-round-minus" />강퇴하기
      </button>
    {/if}
  </Modal>
{:else if modal === 'kick' && selected}
  <Modal title="참가자 강퇴" {close}>
    <p class="mb-6"><b>{selected.name}</b> 님을 내보낼까요?</p>
    <div class="flex gap-3">
      <button class="secondary" onclick={close}>취소</button>
      <button
        class="danger"
        disabled={$busy}
        onclick={() => {
          close()
          void send({ type: 'kick', target: selected!.id })
        }}
      >
        강퇴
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
