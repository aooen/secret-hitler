<script lang="ts">
  import type { Player, RoomInfo } from '../shared/types'
  import Icon from './Icon.svelte'
  import PlayerName from './PlayerName.svelte'
  import Modal from './Modal.svelte'
  import { busy, refresh, send } from './session'
  let { me, rooms }: { me: Player; rooms: RoomInfo[] } = $props()
  let modal = $state<'create' | 'name' | null>(null)
  let text = $state('')
  let refreshing = $state(false)
  function show(which: 'create' | 'name') {
    text = which === 'name' ? me.name : ''
    modal = which
  }
  async function submit(e: SubmitEvent) {
    e.preventDefault()
    if (!modal || !text.trim()) return
    const type = modal
    modal = null
    await send({ type, name: text })
  }
  async function reload() {
    refreshing = true
    await refresh()
    setTimeout(() => (refreshing = false), 500)
  }
</script>

<div class="page">
  <header class="flex items-center justify-between gap-4">
    <img src="./art/logo.png" alt="시크릿 히틀러" width="60" />
    <button class="player" onclick={() => show('name')} aria-label="플레이어 이름 변경">
      <Icon name="boxicons:user-filled" size={17} />{me.name}<Icon name="lucide:pencil" size={15} />
    </button>
  </header>
  <div class="mb-4 flex items-center gap-2">
    <h1 class="text-2xl font-black">방 목록</h1>
    <b class="text-lg text-[var(--fas)]">{rooms.length}</b>
    <button class="icon-btn ml-auto" class:refreshing onclick={reload} aria-label="새로고침">
      <Icon name="lucide:refresh-cw" size={19} />
    </button>
  </div>
  {#if rooms.length === 0}
    <div class="empty flex flex-1 flex-col items-center justify-center gap-2 text-center">
      <div class="portrait"><img src="./art/liberal-person.png" alt="" width="92" /></div>
      <h2 class="mt-3 text-xl font-extrabold">아직 방이 없어요</h2>
      <p class="muted text-[15px]">새 방을 만들어 친구들을 맞이하세요.</p>
    </div>
  {:else}
    <div class="grow space-y-3 overflow-y-auto pb-3">
      {#each rooms as room (room.id)}
        <button
          class="room"
          onclick={() => send({ type: 'join', id: room.id })}
          disabled={room.playing || room.count >= 16 || $busy}
        >
          <span class="flex min-w-0 flex-1 flex-col gap-1.5">
            <span class="text-lg font-extrabold">{room.name}</span>
            <span class="muted flex items-center gap-1.5 text-sm font-semibold">
              <Icon name="boxicons:crown-filled" size={16} /><PlayerName player={room.host} />
            </span>
          </span>
          <span class="flex flex-col items-end gap-1">
            <span class="flex items-center gap-1">
              <Icon name="lucide:users-round" size={16} />{room.count}<span class="muted font-medium">
                / 16
              </span>
            </span>
            {#if room.playing || room.count >= 16}<span class="muted text-xs">
                {room.playing ? '게임 중' : '정원 마감'}
              </span>{/if}
          </span>
          <Icon name="lucide:chevron-right" />
        </button>
      {/each}
    </div>
  {/if}
  <button class="primary mt-4 mb-1" onclick={() => show('create')}>
    <Icon name="lucide:plus" />방 만들기
  </button>
</div>
{#if modal}
  <Modal title={modal === 'create' ? '방 만들기' : '플레이어 이름 변경'} close={() => (modal = null)}>
    <form onsubmit={submit}>
      <div class="field">
        <input
          bind:value={text}
          placeholder={modal === 'create' ? '방 이름을 입력하세요' : '이름을 입력하세요'}
          maxlength={modal === 'create' ? 20 : 8}
          required
        />
        <span class="muted shrink-0 text-xs whitespace-nowrap tabular-nums">
          {[...text].length}/{modal === 'create' ? 20 : 8}
        </span>
      </div>
      <button type="submit" class="primary mt-5" disabled={$busy || !text.trim()}>
        {modal === 'create' ? '만들기' : '변경하기'}
      </button>
    </form>
  </Modal>
{/if}

<style>
  header {
    margin-block: 9px clamp(20px, 4vh, 42px);
    padding-bottom: 16px;
    border-bottom: 1px solid var(--line);
  }
  .player {
    background: #f1ecdd;
    padding: 9px 15px;
    border-radius: 32px;
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: 15px;
  }
  .room {
    display: flex;
    align-items: center;
    text-align: left;
    width: 100%;
    gap: 16px;
    background: #fffdf6;
    border: 1px solid var(--line);
    border-radius: 14px;
    padding: 17px 14px 17px 20px;
    box-shadow: 0 2px 0 var(--line);
  }
  .room:disabled {
    opacity: 0.57;
    box-shadow: none;
  }
  .room:enabled:hover {
    border-color: var(--ink);
  }
  .empty {
    padding-bottom: 15dvh;
  }
  .portrait {
    width: 112px;
    height: 112px;
    background: #ddd9c6;
    border-radius: 100%;
    overflow: hidden;
    padding-top: 14px;
    padding-left: 6px;
    filter: sepia(0.14);
  }
  .refreshing {
    animation: spin 0.5s;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
</style>
