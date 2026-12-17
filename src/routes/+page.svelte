<script lang="ts">
  import Graph from '#lib/components/Graph.svelte'
  import type { PageProps } from './$types'

  let { data }: PageProps = $props()
</script>

<svelte:head>
  <title>CRL</title>
</svelte:head>

<main class="w-screen h-screen overflow-hidden">
  <Graph nodes={data.nodes} links={data.links} />
</main>
