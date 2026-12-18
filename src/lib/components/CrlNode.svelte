<script lang="ts">
  // Shared CRL center node: used identically in the graph overlay and the orbit view.
  import { PROFILE_PHOTO } from '#lib/nodeImages.ts'

  let { onclick }: { onclick?: () => void } = $props()
</script>

<button
  {onclick}
  aria-label="CRL"
  class="w-16 h-16 rounded-full overflow-hidden border border-white cursor-pointer select-none shrink-0"
  style="box-shadow: 0 0 36px rgba(124,77,255,0.45), 0 0 10px rgba(124,77,255,0.2)"
>
  <img src={PROFILE_PHOTO} alt="" class="w-full h-full object-cover" />
</button>
