<script lang="ts">
  import { onMount } from 'svelte'
  import type { GameView, Player } from '../shared/types'
  import { roles } from './labels'
  import { secretNotice } from '../shared/modes'
  import { clockOffset } from './session'
  let {
    game,
    players,
    end,
    audit,
  }: { game: GameView; players: Player[]; end: () => void; audit: () => void } = $props()
  let until = $state(0),
    closing = $state(false)
  let inFlight = false
  function hide() {
    if (inFlight) return
    inFlight = true
    closing = true
    setTimeout(end, 440)
  }
  onMount(() => {
    // All roles share the same timing, typography and backdrop.
    until = game.phase === 'reveal' ? game.deadline! - $clockOffset : Date.now() + 7000
    const timer = setTimeout(hide, Math.max(0, until - Date.now() - 460))
    return () => clearTimeout(timer)
  })
  function name(id: string) {
    return players.find((p) => p.id === id)?.name
  }
</script>

<button class="privacy" class:closing onclick={hide} aria-label="역할 닫기">
  <span class="secret">
    <span class="subtitle">나의 비밀 역할</span>
    <strong>{game.audit ? '감찰관' : game.role && roles[game.role]}</strong>
    <span class="allies">
      {#if game.audit}
        <span>자유당 소속 · 비밀 감사 {game.audit.remaining}회 남음</span>
        <span class="text-sm">토론 중 이 봉투에서 폐기 카드를 확인할 수 있어요.</span>
      {/if}
      {#each ['hitler', 'fascist'] as role}
        {@const friends = game.allies.filter((a) => a.role === role)}
        {#if friends.length}
          <span>
            <b>{role === 'hitler' ? '히틀러' : '파시스트'}</b>
            {friends.map((a) => name(a.id)).join(', ')}
          </span>
        {/if}
      {/each}
      {#if game.modes.secretHitler && game.role === 'fascist'}
        <span class="text-sm mt-2">“시크릿” 히틀러 모드 · {secretNotice}</span>
      {/if}
    </span>
  </span>
  <span class="hint">화면을 누르면 닫힙니다</span>
</button>
{#if !closing && game.audit && (game.audit.canAudit || game.audit.reports.length)}
  <button class="audit-link" onclick={audit}>
    {game.audit.canAudit ? '정부 감사하기' : '기밀 감사 보고서'}
  </button>
{/if}

<style>
  .privacy {
    position: fixed;
    z-index: 30;
    inset: 0;
    background: var(--paper);
    width: 100%;
    display: grid;
    place-items: center;
    color: var(--ink);
    transition: background-color 0.38s;
  }
  .secret {
    width: min(80%, 355px);
    display: grid;
    grid-template-rows: 40px 72px 130px;
    align-content: center;
    text-align: center;
    animation: pop-in 0.2s;
    transition:
      transform 0.43s cubic-bezier(0.55, 0, 0.85, 0.54),
      opacity 0.4s;
  }
  strong {
    font-size: 36px;
    font-weight: 850;
  }
  .subtitle,
  .hint {
    font-size: 15px;
    font-weight: 550;
  }
  .hint {
    position: absolute;
    bottom: 14dvh;
    transition: opacity 0.12s;
  }
  .allies {
    font-weight: 500;
    line-height: 1.6;
    display: flex;
    flex-direction: column;
    gap: 5px;
  }
  b {
    margin-right: 8px;
  }
  .audit-link {
    position: fixed;
    z-index: 31;
    top: 61dvh;
    left: 50%;
    transform: translateX(-50%);
    white-space: nowrap;
    border: 1px solid;
    border-radius: 10px;
    padding: 10px 18px;
    background: var(--paper);
  }
  @media (max-height: 450px) {
    .audit-link {
      top: 74dvh;
      padding: 6px 14px;
    }
  }
  @media (max-height: 450px) {
    .secret {
      grid-template-rows: auto auto auto;
      gap: 5px;
      width: min(90%, 520px);
    }
    .hint {
      bottom: 4dvh;
    }
  }
  .closing {
    background: transparent;
  }
  .closing .secret {
    transform: translate(min(39vw, 245px), calc(-50dvh + var(--safe-top) + 25px)) scale(0.055);
    opacity: 0.25;
  }
  .closing .hint {
    opacity: 0;
  }
</style>
