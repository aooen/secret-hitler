<script lang="ts">
  import type { PolicyRecord } from '../shared/types'
  let { minutes }: { minutes: NonNullable<PolicyRecord['minutes']> } = $props()
</script>

<div class="claims">
  {#each ['president', 'chancellor'] as const as office}
    {@const president = office === 'president'}
    {@const count = president ? 3 : 2}
    {@const liberal = minutes[office]}
    <div
      aria-label={(president ? '대통령' : '수상') +
        ' 진술 · 자유 ' +
        liberal +
        '장, 파시스트 ' +
        (count - liberal) +
        '장'}
    >
      {president ? '대통령' : '수상'}
      {#each Array(count) as _, i}
        <i class:liberal={i < liberal} aria-hidden="true"></i>
      {/each}
    </div>
  {/each}
  {#if minutes.conflict}<b>진술 모순</b>{/if}
</div>

<style>
  .claims,
  .claims div {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 3px;
    font-size: clamp(12px, 3.5vw, 14px);
    font-weight: 700;
    color: var(--ink);
  }
  .claims {
    gap: 12px;
    flex-wrap: wrap;
    row-gap: 2px;
  }
  i {
    width: 0.78em;
    height: 1.12em;
    border-radius: 2px;
    background: var(--fas);
  }
  i.liberal {
    background: var(--jade);
  }
  b {
    color: var(--fas);
    font-weight: 850;
  }
</style>
