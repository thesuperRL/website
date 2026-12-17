<script lang="ts">
  import CornerLink from '#lib/components/CornerLink.svelte'
  import GuestGraph from '#lib/components/GuestGraph.svelte'
  import type { PageProps } from './$types'

  let { data }: PageProps = $props()
</script>

<svelte:head>
  <title>Make my graph! · CRL</title>
</svelte:head>

<main class="w-screen h-screen overflow-hidden">
  <GuestGraph vault={data.vault} guest={data.guest} />
</main>

<!-- Bottom-right stays free: the node panel is a full-height right drawer. -->
<CornerLink href="/graph" label="Graph" icon="graph" side="left" />
