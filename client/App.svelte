<script lang="ts">
  import { t } from './i18n'
  import { onMount } from 'svelte'
  import { state as snapshot, covered, connect, editingName, notice } from './session'
  import Icon from './Icon.svelte'
  import Entry from './Entry.svelte'
  import Rooms from './Rooms.svelte'
  import Table from './Table.svelte'
  onMount(connect)
</script>

<div class:concealed={$covered} inert={$covered}>
  {#if $snapshot?.room}
    {#key $snapshot.room.id}
      <Table room={$snapshot.room} me={$snapshot.me} />
    {/key}
  {:else if $snapshot?.me.name && !$editingName}
    <Rooms rooms={$snapshot.rooms} me={$snapshot.me} />
  {:else if $snapshot}
    {#key $snapshot.me.id}
      <Entry initialName={$snapshot.me.name} />
    {/key}
  {/if}
</div>
{#if $covered}
  <div class="cover">
    <Icon name="lucide:loader-circle" size={28} />
    <span>{$t('session.loading')}</span>
  </div>
{/if}
{#if $notice && !$covered}
  <div class="toast" role="status">{$notice}</div>
{/if}

<style>
  .concealed,
  .concealed :global(dialog) {
    visibility: hidden;
  }
  .cover {
    position: fixed;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 14px;
    z-index: 99;
    font-weight: 700;
    background: var(--paper);
  }
  .cover :global(svg) {
    animation: turning 0.8s linear infinite;
  }
  .toast {
    position: fixed;
    z-index: 91;
    bottom: max(11dvh, 84px);
    left: 50%;
    transform: translateX(-50%);
    width: max-content;
    max-width: 84vw;
    background: var(--ink);
    color: var(--paper);
    border-radius: 12px;
    font-size: 15px;
    font-weight: 600;
    padding: 12px 20px;
    text-align: center;
    pointer-events: none;
  }
  @keyframes turning {
    to {
      transform: rotate(360deg);
    }
  }
</style>
