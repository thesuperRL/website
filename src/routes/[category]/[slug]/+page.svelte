<script lang="ts">
  import LinkCard from '#lib/components/LinkCard.svelte'
  import type { PageProps } from './$types'

  let { data }: PageProps = $props()
</script>

<svelte:head>
  <title>{data.title} · CRL</title>
</svelte:head>

<main class="min-h-screen p-8 page-enter">
  <div class="max-w-3xl mx-auto">
    <a
      href="/{data.category}"
      class="text-violet-400 hover:text-violet-300 text-sm mb-8 inline-block"
    >
      Back
    </a>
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
