<script lang="ts">
  import { distribution } from '../shared/rules'
  import Icon from './Icon.svelte'
  let { n }: { n: number } = $props()
  let count = $derived(distribution(n))
</script>

<div class="people">
  <div class="total">{n}<small> / 16</small></div>
  {#if n < 5}
    <div class="group unknown">
      {#each Array(5) as _, i}
        <span style:opacity={i < n ? 1 : 0.26}><Icon name="boxicons:user-filled" size={17} /></span>
      {/each}
    </div>
    <p>{5 - n}명이 더 필요해요</p>
  {:else}
    <div class="group civil" aria-label={'자유당원 ' + count.liberal + '명'}>
      {#each Array(count.liberal) as _}<Icon name="boxicons:user-filled" size={16} />{/each}
    </div>
    <div class="group party" aria-label={'히틀러 1명과 파시스트 ' + count.fascist + '명'}>
      <Icon name="lucide:chess-king" size={18} />
      {#each Array(count.fascist) as _}<Icon name="boxicons:user-filled" size={16} />{/each}
    </div>
  {/if}
</div>

<style>
  .people {
    display: grid;
    justify-items: center;
    gap: 8px;
    color: var(--cream);
  }
  .total {
    font-size: clamp(34px, 23cqw, 54px);
    font-weight: 900;
    line-height: 1.1;
    margin-bottom: 9px;
    letter-spacing: -0.03em;
  }
  small {
    font-size: 19px;
    font-weight: 600;
    opacity: 0.6;
  }
  .group {
    display: flex;
    justify-content: center;
    align-items: center;
  }
  .civil {
    color: #72d1c5;
  }
  .party {
    color: #fe815d;
  }
  .group :global(svg) {
    width: min(9.7cqw, 19px);
    height: auto;
  }
  p {
    font-size: 14px;
    opacity: 0.8;
    margin-top: 6px;
  }
</style>
