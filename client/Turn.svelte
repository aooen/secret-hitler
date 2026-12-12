<script lang="ts">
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
  let power = $derived(g.power && powers[g.power])
  let published = $derived(g.modes.publicLiberal && g.investigation)
  let minutes = $derived(g.enacted && g.policyHistory.at(-1)?.minutes)
  function who(id: string | null) {
    return room.players.find((p) => p.id === id)?.name ?? ''
  }
  const powerPrompt = { investigate: '조사할 사람', execute: '처형할 사람', special: '다음 대통령', peek: '' }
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
        aria-label={policies[card] +
          ' ' +
          (index + 1) +
          (g.phase === 'president' ? ' 폐기' : g.phase === 'chancellor' ? ' 채택' : '')}
      >
        <img src="./art/{card}.png" alt={policies[card]} />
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
      파시스트 정책 {g.policies.fascist} · {power}
    </div>
  {/if}
{/snippet}

<section class="turn" class:warn={failed || g.chaos} aria-live="polite">
  {#if minutes}<MinutesSummary {minutes} />{/if}
  {#if g.phase === 'reveal' || g.phase === 'countdown'}
    {@render heading('lucide:mail', '비밀 역할을 확인하고 있어요')}
  {:else if g.phase === 'first' || g.phase === 'nominate' || g.phase === 'power'}
    {#if g.phase === 'nominate' && g.round === 1 && g.firstPresident?.method === 'random'}
      <div class="event drawn">
        <Icon name="lucide:dices" size={17} />랜덤 추첨 · {who(g.firstPresident.id)} 대통령
      </div>
    {/if}
    {#if g.phase === 'power'}{@render powerHeading()}{/if}
    {#if g.phase === 'power' && g.countersign?.refused}
      <p class="red">
        수상이 서명을 거부했습니다. {president ? '다른 대상을 고르세요.' : '대통령이 다시 지목합니다.'}
      </p>
    {/if}
    {#if selecting && g.phase === 'first'}
      <p>첫 대통령을 직접 지목하려면 테이블에서 이름을 누르세요</p>
      <button class="veto" disabled={$busy} onclick={() => send({ type: 'randomFirst' })}>
        <Icon name="lucide:dices" size={21} />첫 대통령 랜덤 뽑기
      </button>
    {:else if selecting}
      <button class="choose" onclick={list}>
        {#if g.phase === 'nominate'}수상 후보를 선택하세요
        {:else if g.power}{powerPrompt[g.power]}을 선택하세요{/if}
        <Icon name="lucide:chevron-right" size={18} />
      </button>
      {#if g.modes.publicLiberal && g.power === 'investigate'}
        <p class="red">조사 결과가 모든 참가자에게 공개됩니다</p>
      {:else}
        <p>테이블에서 이름을 누르세요</p>
      {/if}
    {:else}
      {@render heading(
        'lucide:hourglass',
        g.phase === 'first'
          ? '방장이 첫 대통령을 정하고 있어요'
          : g.phase === 'nominate'
            ? who(g.president) + ' 대통령이 수상 후보를 고르고 있어요'
            : who(g.president) + ' 대통령이 대상을 고르고 있어요',
      )}
    {/if}
  {:else if g.phase === 'vote'}
    <h2>
      <Icon name="lucide:vote" />
      {g.mine ? '투표 완료' : g.modes.secretBallot ? '비밀 신임 투표' : '정부 신임 투표'}
      <small>{g.voteCount} / {room.count - g.dead.length}</small>
    </h2>
    {#if !g.mine && !dead}
      <Ballots />
    {:else}
      <p>{dead ? '투표를 지켜보고 있어요' : '모두 투표하면 결과가 공개돼요'}</p>
    {/if}
  {:else if g.phase === 'president' || g.phase === 'chancellor'}
    {#if g.veto === 'denied'}<div class="event">대통령이 거부권을 거절했습니다</div>{/if}
    {#if g.hand.length}
      {@render heading(
        'lucide:scroll-text',
        g.phase === 'president' ? '버릴 정책 1장을 고르세요' : '채택할 정책 1장을 고르세요',
      )}
      {@render hand(true)}
      {#if g.veto === 'available' && chancellor}
        <button disabled={$busy} class="veto" onclick={() => send({ type: 'veto' })}>
          <Icon name="boxicons:stamp" />정책 폐기
        </button>
      {/if}
    {:else}
      {@render heading(
        'lucide:landmark',
        g.phase === 'president'
          ? who(g.president) + ' 대통령이 정책을 검토하고 있어요'
          : who(g.chancellor) + ' 수상이 정책을 선택하고 있어요',
      )}
      {#if g.tally}<p>정부 성립 · 찬성 {g.tally.ja}표 · 반대 {g.tally.nein}표</p>{/if}
    {/if}
  {:else if g.phase === 'veto'}
    {@render heading('boxicons:stamp', who(g.chancellor) + ' 수상이 안건을 거부했습니다')}
    {#if president}
      <p>두 정책을 모두 폐기할까요?</p>
      <div class="actions">
        <button class="secondary" disabled={$busy} onclick={() => send({ type: 'resolve', accept: false })}>
          거절
        </button>
        <button class="veto" disabled={$busy} onclick={() => send({ type: 'resolve', accept: true })}>
          받아들이기
        </button>
      </div>
    {:else}<p>{who(g.president)} 대통령이 거부권을 검토하고 있어요</p>{/if}
  {:else if g.phase === 'minutes'}
    <Minutes game={g} {me} />
  {:else if g.phase === 'countersign' && g.countersign}
    {@render powerHeading()}
    {#if chancellor}
      <h2>{who(g.countersign.proposed)} · {power} 명령에 서명할까요?</h2>
      {#if g.power === 'investigate' && g.modes.publicLiberal}
        <p class="red">서명하면 조사 결과가 모두에게 공개됩니다</p>
      {/if}
      <div class="actions">
        {#if !g.countersign.refused}
          <button
            class="secondary"
            disabled={$busy}
            onclick={() => send({ type: 'countersign', approve: false })}
          >
            서명 거부
          </button>
        {/if}
        <button class="primary" disabled={$busy} onclick={() => send({ type: 'countersign', approve: true })}>
          서명 승인
        </button>
      </div>
    {:else}
      {@render heading('lucide:hourglass', who(g.chancellor) + ' 수상의 서명을 기다리고 있어요')}
      {#if president}<p>명령 대상 · {who(g.countersign.proposed)}</p>{/if}
    {/if}
  {:else if g.phase === 'inspect'}
    {@render powerHeading()}
    {#if published}
      <h2>공개 조사 · {who(g.target)} 님은 {published === 'liberal' ? '자유당' : '파시스트'} 소속</h2>
      {#if president}<button class="primary" disabled={$busy} onclick={() => send({ type: 'ack' })}>
          확인
        </button>{/if}
    {:else if president}
      {#if g.investigation}
        <h2>{who(g.target)} · {g.investigation === 'liberal' ? '자유당' : '파시스트'} 소속</h2>
      {:else}
        {@render hand(false)}
      {/if}
      <button class="primary" disabled={$busy} onclick={() => send({ type: 'ack' })}>확인</button>
    {:else}
      <h2>
        {who(g.president)} 대통령이 {g.target ? who(g.target) + ' 님의 소속을' : '다음 정책 3장을'} 확인하고 있어요
      </h2>
    {/if}
  {:else if g.phase === 'discuss'}
    {#if failed || g.chaos}
      {@render heading(
        'lucide:circle-alert',
        g.chaos
          ? '정부 구성 3회 실패'
          : g.veto === 'accepted'
            ? '대통령이 정책 폐기를 수락했습니다'
            : '정부 구성 실패',
      )}
      {#if g.chaos && g.enacted}<p>정책 더미 맨 위의 <b>{policies[g.enacted]}</b>을 시행했습니다.</p>
      {:else}<p>
          앞으로 <b>{3 - g.tracker}번</b> 더 정부 구성이 실패할 경우<br />정책 더미 위에 있는 카드를 뽑아
          시행합니다.
        </p>{/if}
    {:else if g.enacted}
      <h2 class:red={g.enacted === 'fascist'} class:green={g.enacted === 'liberal'}>
        <Icon name="boxicons:check-circle-filled" size={21} />
        {policies[g.enacted]} 시행 · 토론
      </h2>
      {#if g.power}
        <p>
          {g.power === 'execute'
            ? who(g.target) + ' 처형'
            : g.power === 'special'
              ? who(g.target) + ' 특별 대통령 지명'
              : published
                ? who(g.target) + ' · ' + (published === 'liberal' ? '자유당' : '파시스트') + ' 소속 공개'
                : g.power === 'investigate'
                  ? who(g.target) + ' 충성심 조사 완료'
                  : '정책 미리보기 완료'}
        </p>
      {/if}
    {/if}
    {#if g.modes.inquiry && g.enacted && !g.chaos}
      <Inquiry game={g} players={room.players} {dead} />
    {/if}
    {#if host && !g.inquiry}
      <button class="primary" disabled={$busy} onclick={() => send({ type: 'next' })}>
        다음 <Icon name="lucide:arrow-right" />
      </button>
    {/if}
  {/if}
</section>
{#if request !== null}
  <Modal title="정책 선택 확인" close={() => (request = null)}>
    <p class="mb-5 text-[17px] font-semibold">
      {#if g.phase === 'president'}유일한 {policies[g.hand[request]]}을 버릴까요?
      {:else}{policies[g.hand[request]]}을 채택할까요?{/if}
    </p>
    <div class="actions">
      <button class="secondary" onclick={() => (request = null)}>다시 선택</button>
      <button class="primary" onclick={() => choose(request!, true)}>
        {g.phase === 'president' ? '버리기' : '채택하기'}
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
  .warn p b {
    color: #ffdf94;
    font-weight: 900;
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
