<script lang="ts">
  import { page } from '$app/state'
</script>

<svelte:head>
  <title>{page.status} · CRL</title>
</svelte:head>

<main class="min-h-screen flex flex-col items-center justify-center gap-4 p-8 page-enter">
  <h1 class="text-6xl font-bold text-white">{page.status}</h1>
  <p class="text-slate-400">{page.error?.message ?? 'Something went wrong.'}</p>
  <a href="/" class="text-violet-400 hover:text-violet-300 text-sm">Back to index</a>
</main>
