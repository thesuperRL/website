<script lang="ts">
  // Fixed bottom-corner button linking the top-level pages: the index
  // (profile), the graph, the about orbit, and the guest graph.
  let {
    href,
    label,
    icon,
    side
  }: { href: string; label: string; icon: 'graph' | 'about' | 'index' | 'make'; side: 'left' | 'right' } = $props()
</script>

<a
  {href}
  class="fixed bottom-4 {side === 'left'
    ? 'left-4'
    : 'right-4'} z-10 flex items-center gap-2 rounded-lg bg-void-900/80 border border-void-700 px-3 py-2 text-xs text-slate-300 hover:text-white hover:border-violet-500 transition-colors"
>
  <svg viewBox="0 0 24 24" class="w-4 h-4" aria-hidden="true">
    {#if icon === 'graph'}
      <g fill="none" stroke="currentColor" stroke-width="2">
        <circle cx="6" cy="12" r="2.5" />
        <circle cx="18" cy="5" r="2.5" />
        <circle cx="18" cy="19" r="2.5" />
        <path d="M8.2 10.8l7.6-4.6M8.2 13.2l7.6 4.6" />
      </g>
    {:else if icon === 'about'}
      <!-- same person glyph as the About node in Orbit.svelte -->
      <path
        fill="currentColor"
        d="M12 12c2.7 0 4-1.8 4-4s-1.3-4-4-4-4 1.8-4 4 1.3 4 4 4zm0 2c-2.7 0-8 1.3-8 4v2h16v-2c0-2.7-5.3-4-8-4z"
      />
    {:else if icon === 'make'}
      <!-- plus in a circle: add a node -->
      <g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 8v8M8 12h8" />
      </g>
    {:else}
      <path
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linejoin="round"
        d="M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10"
      />
    {/if}
  </svg>
  {label}
</a>
