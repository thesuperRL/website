<script lang="ts">
  import LinkCard from '#lib/components/LinkCard.svelte'
  import type { PageProps } from './$types'

  let { data }: PageProps = $props()
</script>

<svelte:head>
  <title>{data.kind === 'category' ? data.name : data.title} · CRL</title>
</svelte:head>

<!-- Back to the parent folder, and always back to the graph beside it; one
     link when the parent is the graph itself (a top-level folder). -->
{#snippet backLinks(back: string)}
  <nav class="flex gap-4 text-sm mb-8">
    {#if back !== '/graph'}
      <a href={back} class="text-violet-400 hover:text-violet-300">Back</a>
    {/if}
    <a href="/graph" class="text-violet-400 hover:text-violet-300">Back to graph</a>
  </nav>
{/snippet}

{#if data.kind === 'category'}
  <main class="min-h-screen p-8 page-enter">
    {@render backLinks(data.back)}
    <h1 class="text-3xl font-bold text-white mb-8">{data.name}</h1>
    {#if data.subcategories.length === 0 && data.files.length === 0}
      <p class="text-slate-500">No files yet.</p>
    {:else}
      <ul class="space-y-3">
        <!-- Sub-categories first, marked with a violet edge so a folder reads
             differently from a note. -->
        {#each data.subcategories as sub (sub.url)}
          <li>
            <a
              href={sub.url}
              class="block p-4 rounded-lg bg-void-900 hover:bg-void-800 border-l-2 border-violet-500 transition-colors"
            >
              <span class="font-semibold text-white">{sub.name}</span>
            </a>
          </li>
        {/each}
        {#each data.files as file (file.url)}
          <li>
            <a
              href={file.url}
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
{:else}
  <main class="min-h-screen p-8 page-enter">
    <div class="max-w-3xl mx-auto">
      {@render backLinks(data.back)}
      <h1 class="text-3xl font-bold text-white mb-2">{data.title}</h1>
      {#if data.date}
        <p class="text-sm text-slate-500 mb-8">{data.date}</p>
      {/if}
      {#if data.link}
        <LinkCard href={data.link} />
      {/if}
      <article class="prose prose-invert max-w-none mt-8">
        <!-- Vault markdown is first-party content, rendered server-side. -->
        {@html data.html}
      </article>
    </div>
  </main>
{/if}
