<script lang="ts">
  import { t } from './i18n'
  import { onMount, type Snippet } from 'svelte'
  import Icon from './Icon.svelte'
  let { title, close, children }: { title: string; close: () => void; children: Snippet } = $props()
  let dialog: HTMLDialogElement
  onMount(() => {
    dialog.showModal()
    dialog.querySelector('input')?.focus()
    return () => dialog.close()
  })
</script>

<dialog
  bind:this={dialog}
  aria-label={title}
  oncancel={close}
  onclick={(e) => {
    if (e.target === dialog) close()
  }}
>
  <section>
    <header class="mb-4 flex items-center justify-between gap-2">
      <h2 class="text-xl font-extrabold">{title}</h2>
      <button class="icon-btn -mr-2" onclick={close} aria-label={$t('modal.close')}>
        <Icon name="lucide:x" />
      </button>
    </header>
    {@render children()}
  </section>
</dialog>

<style>
  dialog {
    color: var(--ink);
    margin: auto;
    width: min(410px, calc(100vw - 36px));
    border-radius: 19px;
    background: var(--paper);
    box-shadow: 0 12px 50px #0003;
    max-height: 91dvh;
    animation: pop-in 0.2s;
  }
  section {
    padding: 16px 22px 25px;
  }
  dialog::backdrop {
    background: #1e211ed4;
    backdrop-filter: blur(4px);
  }
</style>
