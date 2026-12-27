<script lang="ts">
  import { art, t, languages, locale, selectLanguage } from './i18n'
  import { untrack } from 'svelte'
  import Icon from './Icon.svelte'
  import Modal from './Modal.svelte'
  import { busy, covered, send } from './session'
  let { initialName }: { initialName: string } = $props()
  let name = $state(untrack(() => initialName))
  let credits = $state(false)
  let input: HTMLInputElement
  async function enter(e: SubmitEvent) {
    e.preventDefault()
    if (!name.trim()) {
      input.focus()
      return
    }
    await send({ type: 'name', name })
  }
</script>

<div class="poster">
  <div class="art" aria-hidden="true">
    {#each ['liberal', 'fascist'] as party}
      <div class="wing {party}">
        <div class="rays"></div>
        <img src="./art/{party}-person.png" alt="" />
      </div>
    {/each}
  </div>
  <div class="frame"></div>
  <label class="language">
    <Icon name="lucide:languages" size={16} />
    <select
      aria-label={$t('entry.language')}
      value={$locale}
      onchange={(event) => selectLanguage(event.currentTarget.value)}
    >
      {#each languages as language (language.code)}
        <option lang={language.code} value={language.code}>{language.name}</option>
      {/each}
    </select>
  </label>
  <div class="registration">
    <div class="brand">
      <div class="stars" aria-hidden="true"><span>★</span>★<span>★</span></div>
      <h1><img src="{$art}logo.png" alt={$t('rooms.title')} /></h1>
    </div>
    <form onsubmit={enter}>
      <label for="name" class="mb-2.5 flex items-center justify-between font-extrabold">
        {$t('entry.name')}
        <span class="text-sm font-medium muted tabular-nums">{[...name].length} / 8</span>
      </label>
      <div class="field">
        <Icon name="lucide:user-round" size={21} />
        <input
          id="name"
          bind:this={input}
          bind:value={name}
          placeholder={$t('entry.placeholder')}
          autocomplete="off"
          maxlength={8}
          enterkeyhint="go"
          required
        />
      </div>
      <button type="submit" disabled={$busy || $covered} class="primary mt-3.5">
        {$t('entry.enter')}
        <Icon name="lucide:arrow-right" size={22} />
      </button>
      <div class="meta flex items-center justify-center gap-2">
        <Icon name="lucide:users-round" size={17} />
        {$t('entry.players')} <span>·</span>
        {$t('entry.local')}
      </div>
    </form>
  </div>
  <button class="credits" aria-label={$t('entry.credits')} onclick={() => (credits = true)}>
    <Icon name="lucide:info" size={15} />
    {$t('entry.credits')}
  </button>
</div>
{#if credits}
  <Modal title={$t('entry.credits')} close={() => (credits = false)}>
    <div class="space-y-3 text-sm leading-relaxed">
      <p>
        <strong>© 2026 aooen</strong><br />
        {$t('entry.code')}
        <a href="./licenses/mit.txt" target="_blank" rel="noreferrer">{$t('entry.mit')}</a>{$t(
          'entry.licenseEnd',
        )}<br />
        <a
          class="inline-block max-w-full"
          href="https://github.com/aooen/secret-hitler"
          target="_blank"
          rel="noreferrer"
        >
          https://github.com/aooen/secret-hitler
        </a>
      </p>
      <p>{$t('entry.thirdParty')}</p>
      <p>
        <strong>{$t('entry.original')}</strong><br />
        <a href="https://www.secrethitler.com/" target="_blank" rel="noreferrer">Secret Hitler</a> ·
        <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noreferrer">
          CC BY-NC-SA 4.0
        </a><br />
        Mike Boxleiter, Tommy Maranges, Max Temkin &amp; Mac Schubert / Goat, Wolf, &amp; Cabbage LLC
      </p>
      <p>{$t('entry.translator')}</p>
      <p>{$t('entry.adaptation')}</p>
      <p class="muted">
        <a href="./licenses/pretendard.txt" target="_blank" rel="noreferrer">Pretendard</a> (OFL 1.1) ·
        <a href="./licenses/lucide.txt" target="_blank" rel="noreferrer">Lucide</a> (ISC/MIT) ·
        <a href="./licenses/boxicons.txt" target="_blank" rel="noreferrer">Boxicons</a> (MIT)
      </p>
      <p class="muted">{$t('entry.unofficial')}</p>
    </div>
  </Modal>
{/if}

<style>
  .language {
    position: absolute;
    right: calc(var(--edge) + 9px);
    top: max(calc(var(--edge) + 9px), calc(env(safe-area-inset-top) + 9px));
    display: flex;
    gap: 4px;
    align-items: center;
    font-size: 13px;
    font-weight: 700;
    z-index: 2;
    padding: 0 6px;
    background: var(--paper);
    border: 1px solid var(--line);
    border-radius: 10px;
  }
  .language select {
    cursor: pointer;
    height: 34px;
    min-width: 60px;
    color: var(--ink);
    background: transparent;
  }
  @media (max-width: 420px) {
    .language :global(svg) {
      display: none;
    }
  }
  @media (orientation: landscape) and (max-height: 535px) {
    .language {
      top: auto;
      right: auto;
      left: calc(var(--edge) + 12px);
      bottom: calc(var(--edge) + 10px);
    }
  }
  .poster {
    --edge: clamp(12px, 1.6vw, 28px);
    background: radial-gradient(ellipse at center, #fffbec 0%, #f9f2dc 62%, #eee1bf);
    height: 100dvh;
    position: relative;
    isolation: isolate;
    overflow: hidden;
    display: grid;
    place-items: center;
  }
  .poster::after {
    content: '';
    position: absolute;
    background: url('./grain.svg');
    opacity: 0.19;
    mix-blend-mode: multiply;
    inset: 0;
    pointer-events: none;
  }
  .frame {
    position: absolute;
    z-index: 1;
    inset: var(--edge);
    border: 2px solid #2b2c2ac4;
    outline: 1px solid #2b2c2a99;
    outline-offset: -7px;
    opacity: 0.85;
    pointer-events: none;
  }
  .art {
    position: absolute;
    inset: 0;
    overflow: hidden;
    z-index: -1;
  }
  .wing {
    width: 50%;
    position: absolute;
    inset: 0 auto 0 0;
    overflow: hidden;
  }
  .fascist {
    transform: scaleX(-1);
    left: 50%;
  }
  .rays {
    position: absolute;
    inset: 0;
    clip-path: polygon(0 0, 86% 100%, 0 100%);
    background:
      repeating-conic-gradient(from -8deg at -20% 119%, #fff2 0 7deg, transparent 7deg 16deg), #42938a;
  }
  .fascist .rays {
    background-color: #c64123;
  }
  .rays::after {
    content: '';
    position: absolute;
    inset: 0;
    background: radial-gradient(#2b2c2a44 0.75px, transparent 1.2px) 0 0/4px 4px;
  }
  .wing img {
    position: absolute;
    width: min(70%, 55vh);
    left: -3%;
    bottom: -2px;
  }
  .liberal img {
    width: min(72%, 59vh);
    left: -6%;
  }
  .registration {
    width: clamp(320px, 26vw, 390px);
    display: grid;
    justify-items: center;
    gap: clamp(20px, 4.8dvh, 52px);
    margin-bottom: 3dvh;
  }
  .brand {
    display: grid;
    justify-items: center;
    gap: clamp(8px, 2dvh, 24px);
  }
  .stars {
    display: flex;
    gap: 9px;
    align-items: center;
    color: var(--fas);
    font-size: 24px;
    line-height: 1;
  }
  .stars span {
    font-size: 16px;
  }
  .stars::before,
  .stars::after {
    content: '';
    width: clamp(44px, 6vw, 84px);
    height: 1px;
    background: #2b2c2a88;
    margin-inline: 6px;
  }
  h1 img {
    width: min(37dvh, 28vw, 390px);
  }
  form {
    width: 100%;
  }
  .primary {
    height: 55px;
    font-size: 18px;
  }
  .meta {
    margin-top: 24px;
    color: var(--muted);
    font-size: 14px;
    font-weight: 600;
  }
  .credits {
    position: absolute;
    bottom: calc(var(--edge) + 12px);
    color: var(--muted);
    font-size: 12px;
    font-weight: 600;
    padding: 10px;
    display: flex;
    gap: 5px;
    align-items: center;
  }
  @media (max-width: 1000px) {
    .wing img {
      left: -14%;
    }
    .liberal img {
      left: -17%;
    }
    .rays {
      clip-path: polygon(0 10%, 78% 100%, 0 100%);
    }
  }
  @media (max-width: 740px), (max-aspect-ratio: 4/5) {
    .frame {
      inset: max(env(safe-area-inset-top), 12px) 12px max(env(safe-area-inset-bottom), 12px);
      border-width: 1.5px;
      outline-offset: -5px;
    }
    .art {
      bottom: 50%;
      border-bottom: 2px solid var(--ink);
    }
    .wing img {
      width: min(82%, 24dvh);
      left: -14%;
    }
    .liberal img {
      width: min(82%, 26dvh);
      left: -12%;
    }
    .rays {
      clip-path: polygon(0 0, 85% 100%, 0 100%);
    }
    .registration {
      width: min(76%, 350px);
      margin: 0;
      height: 100%;
      grid-template-rows: 50% 50%;
      gap: 0;
    }
    .brand {
      align-self: start;
      gap: 1.3dvh;
      margin-top: max(calc(env(safe-area-inset-top) + 22px), 6dvh);
    }
    .stars {
      font-size: 19px;
      gap: 7px;
    }
    .stars span {
      font-size: 13px;
    }
    h1 img {
      width: min(23.5dvh, 49vw);
      filter: drop-shadow(0 2px 0 var(--cream));
    }
    form {
      align-self: center;
      margin-bottom: 5dvh;
    }
    .meta {
      margin-top: clamp(14px, 3dvh, 28px);
      font-size: 13px;
    }
    .credits {
      bottom: max(calc(env(safe-area-inset-bottom) + 8px), 3dvh);
    }
  }
  @media (max-height: 600px) {
    .brand {
      gap: 4px;
    }
    .meta {
      display: none;
    }
    .credits {
      bottom: 16px;
    }
    form {
      margin-bottom: 0;
    }
    .field,
    .primary {
      height: 46px;
    }
  }
  @media (max-height: 480px) {
    .poster {
      overflow: auto;
    }
    .art,
    .brand,
    .frame,
    .meta {
      display: none;
    }
    .registration {
      display: flex;
      height: auto;
      padding-block: 20px;
      margin: auto;
    }
  }
  @media (orientation: landscape) and (min-width: 540px) and (max-height: 535px) {
    .poster {
      display: grid;
    }
    .frame {
      display: block;
    }
    .art,
    .meta {
      display: none;
    }
    .credits {
      right: 22px;
      bottom: 20px;
    }
    .brand {
      display: grid;
      margin-top: 0;
      align-self: center;
    }
    h1 img {
      width: min(33vw, 52dvh);
    }
    .stars {
      display: none;
    }
    .registration {
      display: flex;
      align-items: center;
      gap: 6vw;
      width: min(80vw, 635px);
      height: auto;
    }
    form {
      margin-bottom: 0;
    }
  }
</style>
