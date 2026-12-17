<script lang="ts">
  import type { PageProps } from './$types'

  let { data }: PageProps = $props()
</script>

<svelte:head>
  <title>{data.name} · CRL</title>
</svelte:head>

<main class="min-h-screen p-8 page-enter">
  <a href="/" class="text-violet-400 hover:text-violet-300 text-sm mb-8 inline-block">
    Back to graph
  </a>
  <h1 class="text-3xl font-bold text-white mb-8">{data.name}</h1>
  {#if data.files.length === 0}
    <p class="text-slate-500">No files yet.</p>
  {:else}
    <ul class="space-y-3">
      {#each data.files as file (file.slug)}
        <li>
          <a
            href="/{data.slug}/{file.slug}"
            class="block p-4 rounded-lg bg-void-900 hover:bg-void-800 transition-colors"
          >
            <span class="font-semibold text-white">{file.title}</span>
            {#if file.date}
              <span class="ml-3 text-xs text-slate-500">{file.date}</span>
            {/if}
          </a>
        </li>
      {/each}
    </ul>
  {/if}
</main>
