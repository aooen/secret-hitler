<script lang="ts">
  import type { Modes } from '../shared/types'
  import { modes } from '../shared/modes'
  import { t } from './i18n'
  import { send, busy } from './session'
  import Modal from './Modal.svelte'
  import Icon from './Icon.svelte'

  let { settings, host, close }: { settings: Modes; host: boolean; close: () => void } = $props()
  let expanded = $state<keyof Modes | null>(null)
</script>

<Modal title={$t('mode.title')} {close}>
  <p class="muted text-sm">{host ? $t('mode.hostHint') : $t('mode.guestHint')}</p>
  {#each modes as mode}
    {@const title = $t('mode.' + mode.key + '.title')}
    {@const active = settings[mode.key]}
    {@const open = expanded === mode.key}
    <div class="option">
      <strong>{title}</strong>
      <button
        class="icon-btn"
        aria-label={$t('mode.about', { title })}
        aria-expanded={open}
        onclick={() => (expanded = open ? null : mode.key)}
      >
        <Icon name="lucide:info" size={18} />
      </button>
      <button
        class="toggle"
        role="switch"
        aria-label={title}
        aria-checked={active}
        disabled={!host || $busy}
        onclick={() => send({ type: 'modes', modes: { ...settings, [mode.key]: !active } })}
      >
        <span class:active></span>
      </button>
    </div>
    {#if open}<p class="detail">{$t('mode.' + mode.key + '.description')}</p>{/if}
  {/each}
</Modal>

<style>
  .option {
    display: flex;
    align-items: center;
    margin-top: 12px;
    border-top: 1px solid var(--line);
    padding-top: 10px;
  }
  strong {
    font-size: clamp(14px, 4.2vw, 17px);
    font-weight: 800;
  }
  .icon-btn {
    color: var(--muted);
  }
  .toggle {
    margin-left: auto;
    height: 44px;
    flex-shrink: 0;
  }
  .toggle span {
    display: block;
    width: 46px;
    border-radius: 20px;
    background: #918e81;
    padding: 3px;
  }
  .toggle span::before {
    content: '';
    display: block;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: white;
    transition: transform 0.16s;
  }
  .toggle .active {
    background: var(--teal);
  }
  .active::before {
    transform: translateX(20px);
  }
  .detail {
    font-size: 14px;
    font-weight: 550;
    line-height: 1.6;
    background: #f2ebd8;
    padding: 12px;
    border-radius: 10px;
  }
</style>
