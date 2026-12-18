<script lang="ts">
  import '../app.css'
  import Starfield from '#lib/components/Starfield.svelte'

  let { children } = $props()
</script>

<!-- In the layout so it survives navigation: the /graph <-> /about zoom moves
     one continuous sky. -->
<Starfield />

{@render children()}
