<script lang="ts">
  import { onMount } from 'svelte'
  import type { GameView, Player } from '../shared/types'
  import { roles } from './labels'
  import { t } from './i18n'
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

<button class="privacy" class:closing onclick={hide} aria-label={$t('role.close')}>
  <span class="secret">
    <span class="subtitle">{$t('role.secret')}</span>
    <strong>{game.audit ? $t('role.auditor') : game.role && $roles[game.role]}</strong>
    <span class="allies">
      {#if game.audit}
        <span>{$t('role.audits', { count: game.audit.remaining })}</span>
        <span class="text-sm">{$t('role.auditHint')}</span>
      {/if}
      {#each ['hitler', 'fascist'] as role}
        {@const friends = game.allies.filter((a) => a.role === role)}
        {#if friends.length}
          <span>
            <b>{role === 'hitler' ? $roles.hitler : $roles.fascist}</b>
            {friends.map((a) => name(a.id)).join(', ')}
          </span>
        {/if}
      {/each}
      {#if game.modes.secretHitler && game.role === 'fascist'}
        <span class="text-sm mt-2">{$t('mode.secretHitler.title')} · {$t('mode.secretNotice')}</span>
      {/if}
    </span>
  </span>
  <span class="hint">{$t('role.hint')}</span>
</button>
{#if !closing && game.audit && (game.audit.canAudit || game.audit.reports.length)}
  <button class="audit-link" onclick={audit}>
    {game.audit.canAudit ? $t('role.audit') : $t('audit.report')}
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
