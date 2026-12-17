<script lang="ts">
  import CornerLink from '#lib/components/CornerLink.svelte'
  import Orbit from '#lib/components/Orbit.svelte'
</script>

<svelte:head>
  <title>About · CRL</title>
</svelte:head>

<main class="w-screen h-screen overflow-hidden flex items-center justify-center">
  <Orbit />
</main>

<CornerLink href="/" label="Index" icon="index" side="right" />
