<script lang="ts">
  // Shared CRL center node: used identically in the graph overlay and the orbit view.
  let { onclick }: { onclick?: () => void } = $props()
</script>

<button
  {onclick}
  class="w-16 h-16 rounded-full bg-white text-void-950 font-bold text-sm flex items-center justify-center hover:bg-slate-100 transition-colors cursor-pointer select-none shrink-0"
  style="box-shadow: 0 0 36px rgba(124,77,255,0.45), 0 0 10px rgba(124,77,255,0.2)"
>
  CRL
</button>
