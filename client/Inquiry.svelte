<script lang="ts">
  import type { GameView, Player } from '../shared/types'
  import { t } from './i18n'
  import { busy, send } from './session'
  import Modal from './Modal.svelte'
  import Icon from './Icon.svelte'
  let { game, players, dead }: { game: GameView; players: Player[]; dead: boolean } = $props()
  let poll = $derived(game.inquiry)
  let result = $derived(game.policyHistory.at(-1)?.inquiry)
  let open = $state(false)
</script>

{#if poll}
  <div class="poll">
    <span>{$t('inquiry.remaining', { count: poll.remaining, required: poll.required })}</span>
    <b>{$t('inquiry.submitted', { count: poll.submitted, total: players.length - game.dead.length })}</b>
  </div>
  {#if !dead && poll.mine === null}
    <div class="flex w-full gap-2">
      <button class="secondary" disabled={$busy} onclick={() => send({ type: 'inquiry', request: false })}>
        {$t('inquiry.skip')}
      </button>
      <button class="primary" disabled={$busy} onclick={() => send({ type: 'inquiry', request: true })}>
        {$t('inquiry.request')}
      </button>
    </div>
  {:else}
    <span class="text-sm">
      {#if !dead}{poll.mine ? $t('inquiry.requested') : $t('inquiry.skipped')} ·
      {/if}{$t('inquiry.pending')}
    </span>
  {/if}
{:else if result}
  {@const count = result.liberal}
  <button class="result" onclick={() => (open = true)}>
    {$t('inquiry.title')} · {count === null
      ? $t('inquiry.failed')
      : $t('inquiry.summary', { liberal: count, fascist: 3 - count })}
    <Icon name="lucide:chevron-right" size={16} />
  </button>
  {#if open}
    <Modal title={$t('inquiry.result')} close={() => (open = false)}>
      <div class="text-left font-semibold">
        <p>{$t('inquiry.requesters', { count: result.requesters.length })}</p>
        <p class="muted my-2">
          {players
            .filter((p) => result.requesters.includes(p.id))
            .map((p) => p.name)
            .join(', ')}
        </p>
        {#if count === null}
          <p>{$t('inquiry.notEnough')}</p>
        {:else}
          <p>{$t('inquiry.hand')}</p>
          <p>{$t('inquiry.composition', { liberal: count, fascist: 3 - count })}</p>
        {/if}
      </div>
    </Modal>
  {/if}
{/if}

<style>
  .poll {
    width: 100%;
    display: flex;
    justify-content: space-between;
    gap: 5px;
    font-size: clamp(12px, 3.55vw, 15px);
    font-weight: 650;
  }
  .result {
    display: flex;
    align-items: center;
    padding: 7px 10px;
    background: #f2ebd8;
    border-radius: 8px;
    font-size: 14px;
  }
  @media (max-height: 675px) {
    .primary,
    .secondary {
      min-height: 38px;
      font-size: 14px;
      padding: 0 6px;
    }
  }
</style>
