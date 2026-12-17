<script lang="ts">
  import CornerLink from '#lib/components/CornerLink.svelte'
  import type { PageProps } from './$types'

  let { data }: PageProps = $props()

  interface Link {
    label: string
    href?: string
  }

  // ── Edit your page here ─────────────────────────────────────────────────
  // Photo floated beside the description, e.g. '/images/me.jpg' for a file at
  // static/images/me.jpg. null hides it.
  const PHOTO: string | null = null

  // One entry per course you TA'd; terms without an href render as plain text.
  // e.g. { course: '15-122 Principles of Imperative Computation', terms: [{ label: 'Fall 2026', href: 'https://...' }] }
  const TA: { course: string; terms: Link[] }[] = [
    { course: '15-150 Principles of Functional Programming', terms: [{ label: 'Fall 2026' }] },
    { course: '15/18-330 Introduction to Computer Security', terms: [{ label: 'Spring 2027' }] }
  ]

  // Courses taken. A course links to its review automatically when a note
  // whose name starts with its number exists under website-slash-blog/CMU/Courses.
  const COURSES: { code: string; name: string }[] = [
    { code: '15-251', name: 'Great Ideas in Theoretical Computer Science' },
    { code: '21-242', name: 'Matrix Theory' },
    { code: '21-269', name: 'Vector Analysis' }
  ]

  // Flip to true once PUBLICATIONS has entries.
  const SHOW_PUBLICATIONS = false
  const PUBLICATIONS: {
    title: string
    authors: string
    venue: string // e.g. 'IEEE Symposium on Security and Privacy'
    short: string // e.g. 'S&P 2026'
    links: Link[] // e.g. [{ label: 'pdf', href: '...' }, { label: 'code', href: '...' }]
    notes?: string[] // awards etc., rendered with a ★
  }[] = []
  // ────────────────────────────────────────────────────────────────────────

  const LINK = 'text-violet-400 hover:text-violet-300'
</script>

<svelte:head>
  <title>Ryan Li · CRL</title>
</svelte:head>

{#snippet links(items: Link[])}
  {#each items as item, i (item.label)}{#if i},{/if}
    {#if item.href}<a href={item.href} class={LINK}>{item.label}</a>{:else}{item.label}{/if}
  {/each}
{/snippet}

<main class="min-h-screen p-8 pb-20 page-enter">
  <div class="max-w-3xl mx-auto text-slate-300 leading-relaxed">
    <h1 class="text-3xl font-bold text-white mb-8">Ryan Li</h1>

    <section class="flow-root">
      {#if PHOTO}
        <img src={PHOTO} alt="Ryan Li" class="float-left w-40 rounded-lg mr-6 mb-4" />
      {/if}
      <!-- Your description goes here. -->
      <p class="text-slate-500 italic">Description goes here.</p>
    </section>

    <hr class="my-8 border-void-700" />
    <h2 class="text-xl font-semibold text-white mb-4">Teaching Assistant</h2>
    {#if TA.length === 0}
      <p class="text-slate-500">Nothing yet.</p>
    {:else}
      <ul class="list-disc pl-6 space-y-1">
        {#each TA as entry (entry.course)}
          <li>{entry.course}: {@render links(entry.terms)}</li>
        {/each}
      </ul>
    {/if}

    <hr class="my-8 border-void-700" />
    <h2 class="text-xl font-semibold text-white mb-4">Courses taken</h2>
    <ul class="list-disc pl-6 space-y-1">
      {#each COURSES as course (course.code)}
        {@const review = data.reviews[course.code]}
        <li>
          {#if review}
            <a href={review} class={LINK}>{course.code} {course.name}</a>
          {:else}
            {course.code} {course.name}
          {/if}
        </li>
      {/each}
    </ul>

    {#if SHOW_PUBLICATIONS}
      <hr class="my-8 border-void-700" />
      <h2 class="text-xl font-semibold text-white mb-4">Publications</h2>
      <ul class="list-disc pl-6 space-y-4">
        {#each PUBLICATIONS as pub (pub.title)}
          <li>
            <strong class="text-white">{pub.title}</strong><br />
            {pub.authors}<br />
            <em>{pub.venue}</em> (<strong>{pub.short}</strong>).<br />
            [{@render links(pub.links)}]
            {#each pub.notes ?? [] as note (note)}
              <br />★ <strong>{note}</strong>
            {/each}
          </li>
        {/each}
      </ul>
    {/if}

    <hr class="my-8 border-void-700" />
    <h2 class="text-xl font-semibold text-white mb-4">Contact</h2>
    <p>
      <strong>ryanli2</strong> at <strong>andrew</strong> dot <strong>cmu</strong> dot <strong>edu</strong>
    </p>
  </div>
</main>

<CornerLink href="/graph" label="Go to graph" icon="graph" side="left" />
<CornerLink href="/about" label="About" icon="about" side="right" />
