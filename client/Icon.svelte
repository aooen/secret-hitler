<script lang="ts" module>
  declare const ICON_SVG: Record<string, string>
  const icons = ICON_SVG
</script>

<script lang="ts">
  let { name, size = 20 }: { name: string; size?: number } = $props()
</script>

<svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style="flex-shrink:0">
  <!-- eslint-disable-next-line svelte/no-at-html-tags -- Only the bundled Iconify SVG map supplies markup. -->
  {@html icons[name]}
</svg>
