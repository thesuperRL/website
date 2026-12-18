<script lang="ts">
  import CornerLink from '#lib/components/CornerLink.svelte'
  import Graph from '#lib/components/Graph.svelte'
  import SongEmbed from '#lib/components/SongEmbed.svelte'
  import type { PageProps } from './$types'

  let { data }: PageProps = $props()
</script>

<svelte:head>
  <title>Graph · CRL</title>
</svelte:head>

<main class="w-screen h-screen overflow-hidden">
  <Graph nodes={data.nodes} links={data.links} />
</main>

<CornerLink href="/" label="Index" icon="index" side="right" />
<SongEmbed uri="spotify:track:4YCLQT5CSefjZxebJx8wff" />
