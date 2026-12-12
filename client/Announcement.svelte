<script lang="ts">
  import type { GameView, Player } from '../shared/types'
  import { powers, symbols, policies } from './labels'
  import Icon from './Icon.svelte'

  let { game, players }: { game: GameView; players: Player[] } = $props()
  let previous = ''
  let message = $state<ReturnType<typeof describe>>()
  let timeout: ReturnType<typeof setTimeout>
  function describe(g: GameView) {
    const name = (id: string | null) => players.find((p) => p.id === id)?.name
    if (g.round === 1 && g.phase === 'nominate' && g.firstPresident?.method === 'random')
      return {
        title: '첫 대통령 랜덤 추첨',
        sub: name(g.firstPresident.id) + ' 님이 뽑혔습니다',
        icon: 'lucide:dices',
        style: 'drawn',
      }
    const votes = g.tally ? '찬성 ' + g.tally.ja + '표  ·  반대 ' + g.tally.nein + '표' : ''
    if (g.phase === 'president')
      return { title: '정부 성립', sub: votes, icon: 'lucide:landmark', style: 'elected' }
    if (g.phase === 'veto')
      return {
        title: '정책 폐기 요청',
        sub: name(g.chancellor) + ' 수상의 거부권 행사',
        icon: 'boxicons:stamp',
        style: 'vetoed',
      }
    if (g.modes.publicLiberal && g.investigation) {
      return {
        title: name(g.target) + ' · ' + (g.investigation === 'liberal' ? '자유당' : '파시스트') + ' 소속',
        sub: '퍼블릭 리버럴 모드 · 조사 결과 공개',
        icon: symbols.investigate,
        style: g.investigation,
      }
    }
    if (g.phase === 'power' && g.countersign?.refused)
      return {
        title: '수상 서명 거부',
        sub: '대통령이 대상을 다시 지목합니다',
        icon: 'boxicons:stamp',
        style: 'vetoed',
      }
    if (g.phase === 'power' || (g.phase === 'inspect' && g.power === 'peek')) {
      return {
        title: powers[g.power!],
        sub: '파시스트 정책 ' + g.policies.fascist + ' · ' + name(g.president) + ' 대통령',
        icon: symbols[g.power!],
        style: 'dangerous',
      }
    }
    if (g.phase !== 'discuss') return
    if (g.chaos)
      return {
        title: '혼란 발생',
        sub: policies[g.enacted!] + ' 자동 시행',
        icon: 'lucide:circle-alert',
        style: 'dangerous',
      }
    if (!g.enacted)
      return {
        title: g.veto === 'accepted' ? '정책 폐기' : '정부 구성 실패',
        sub: g.veto === 'accepted' ? '거부권 승인 · 선거 마커 +1' : votes,
        icon: 'lucide:circle-alert',
        style: 'dangerous',
      }
    if (g.power === 'execute')
      return {
        title: '처형',
        sub: name(g.target) + ' 님이 탈락했습니다',
        icon: 'lucide:skull',
        style: 'dangerous',
      }
    if (!g.power)
      return {
        title: policies[g.enacted] + ' 시행',
        sub: '제' + g.round + '라운드 · 토론 시작',
        icon: 'lucide:scroll-text',
        style: g.enacted,
      }
  }
  $effect(() => {
    const current =
      game.id + '-' + (game.modes.publicLiberal && game.investigation ? 'public-' + game.round : game.step)
    if (current === previous) return
    clearTimeout(timeout)
    message = previous ? describe(game) : undefined
    previous = current
    if (message) timeout = setTimeout(() => (message = undefined), 2300)
  })
</script>

{#if message}
  {#key game.step}
    <div class="broadcast {message.style}" role="status">
      <div class="flash"></div>
      <div class="stripe">
        <div class="symbol"><Icon name={message.icon} size={76} /></div>
        <strong>{message.title}</strong>
        <span>{message.sub}</span>
      </div>
    </div>
  {/key}
{/if}

<style>
  .broadcast {
    --bg: var(--dark);
    --fg: var(--cream);
    position: fixed;
    z-index: 6;
    left: 50%;
    top: 42%;
    transform: translate(-50%, -50%);
    width: min(100%, 570px);
    pointer-events: none;
    filter: drop-shadow(0 6px 8px #251f162c);
    overflow: hidden;
    padding-block: 20px;
  }
  .dangerous,
  .fascist {
    --bg: var(--fas-dark);
  }
  .liberal {
    --bg: var(--teal);
  }
  .vetoed,
  .drawn {
    --bg: #ffd667;
    --fg: var(--ink);
  }
  .stripe {
    position: relative;
    border-block: 3px solid var(--ink);
    outline: 1px solid var(--fg);
    outline-offset: -8px;
    display: grid;
    text-align: center;
    padding: 19px 12px 21px;
    color: var(--fg);
    background: repeating-linear-gradient(130deg, #ffffff0a 0px 8px, transparent 8px 16px), var(--bg);
    animation: sweep 2.2s both;
    overflow: hidden;
  }
  strong {
    font-size: clamp(25px, 7vw, 32px);
    font-weight: 950;
    transform: skew(-6deg);
    letter-spacing: -0.03em;
  }
  span {
    font-size: 14px;
    font-weight: 650;
  }
  .symbol {
    position: absolute;
    left: 5%;
    top: 15%;
    opacity: 0.15;
    transform: rotate(-12deg);
  }
  .flash {
    position: absolute;
    inset: 0;
    background: var(--bg);
    clip-path: polygon(0 12%, 26% 15%, 72% 4%, 50% 10%, 100% 0, 100% 87%, 60% 92%, 66% 95%, 0 100%);
    animation: sweep 2s 0.05s both;
    opacity: 0.35;
  }
  @keyframes sweep {
    0% {
      transform: translateX(-105%) rotate(-3deg);
    }
    12% {
      transform: translateX(1%) rotate(-2deg);
    }
    17%,
    82% {
      transform: translateX(0) rotate(-2deg);
    }
    100% {
      transform: translateX(105%) rotate(-2deg);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .stripe {
      animation: none;
    }
    .flash {
      display: none;
    }
  }
  @media (orientation: landscape) and (max-height: 535px) {
    .broadcast {
      width: 54%;
      left: 29%;
      top: 50%;
    }
  }
</style>
