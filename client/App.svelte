<script lang="ts">
  import { t } from './i18n'
  import { onMount } from 'svelte'
  import { state as snapshot, covered, connect, editingName, notice } from './session'
  import Entry from './Entry.svelte'
  import Rooms from './Rooms.svelte'
  import Table from './Table.svelte'
  onMount(connect)
  let reconnecting = $state(false)
  $effect(() => {
    reconnecting = false
    if (!$covered) return
    const timer = setTimeout(() => {
      reconnecting = true
    }, 1500)
    return () => clearTimeout(timer)
  })
</script>

<div inert={$covered && !!($snapshot?.room || ($snapshot?.me.name && !$editingName))}>
  {#if $snapshot?.room}
    {#key $snapshot.room.id}
      <Table room={$snapshot.room} me={$snapshot.me} />
    {/key}
  {:else if $snapshot?.me.name && !$editingName}
    <Rooms rooms={$snapshot.rooms} me={$snapshot.me} />
  {:else}
    {#key $snapshot?.me.name ? $snapshot.me.id : ''}
      <Entry initialName={$snapshot?.me.name ?? ''} />
    {/key}
  {/if}
</div>
{#if reconnecting}
  <div class="toast reconnecting" role="status">{$t('session.reconnecting')}</div>
{:else if $notice}
  <div class="toast" role="status">{$notice}</div>
{/if}

<style>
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
</style>
