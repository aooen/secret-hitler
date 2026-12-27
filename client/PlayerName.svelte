<script lang="ts">
  import { t } from './i18n'
  import type { Player } from '../shared/types'
  import Icon from './Icon.svelte'
  let {
    player,
    self = false,
    compact = false,
  }: { player: Player; self?: boolean; compact?: boolean } = $props()
</script>

<span class="player-name">
  <span class:truncate={compact}>{self ? $t('playerName.self', { name: player.name }) : player.name}</span>
  {#if player.isAI}
    <span class="robot" role="img" aria-label="AI" title="AI">
      <Icon name="boxicons:robot" size={16} />
    </span>
  {/if}
</span>

<style>
  .player-name {
    display: flex;
    align-items: center;
    gap: 0.18em;
    min-width: 0;
    max-width: 100%;
  }
  .robot {
    display: flex;
    flex: none;
    color: var(--ink);
  }
  .robot :global(svg) {
    width: 1.14em;
    height: 1.14em;
  }
</style>
