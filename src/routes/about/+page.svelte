<script lang="ts">
  import CornerLink from '#lib/components/CornerLink.svelte'
  import Orbit from '#lib/components/Orbit.svelte'
  import SongEmbed from '#lib/components/SongEmbed.svelte'
</script>

<svelte:head>
  <title>About · CRL</title>
</svelte:head>

<main class="w-screen h-screen overflow-hidden flex items-center justify-center">
  <Orbit />
</main>

<CornerLink href="/" label="Index" icon="index" side="right" />
<SongEmbed uri="spotify:track:4Jn7vxymfReld4QVZ4QTIG" />
