<script lang="ts">
  import CornerLink from '#lib/components/CornerLink.svelte'
  import { PROFILE_PHOTO } from '#lib/nodeImages.ts'
  import type { PageProps } from './$types'

  let { data }: PageProps = $props()

  interface Link {
    label: string
    href?: string
  }

  // ── Edit your page here ─────────────────────────────────────────────────
  // One entry per course you TA'd; terms without an href render as plain text.
  // e.g. { course: '15-122 Principles of Imperative Computation', terms: [{ label: 'Fall 2026', href: 'https://...' }] }
  const TA: { course: string; terms: Link[] }[] = [
    { course: '15-150 Principles of Functional Programming', terms: [{ label: 'Fall 2026' }] },
    { course: '15/18-330 Introduction to Computer Security', terms: [{ label: 'Spring 2027' }] }
  ]

  // Notable coursework. A course links to its review automatically when a note
  // whose name starts with its number exists under website-slash-blog/CMU/Courses.
  const COURSES: { code: string; name: string }[] = [
    { code: '15-210', name: 'Parallel and Sequential Data Structures and Algorithms' },
    { code: '15-251', name: 'Great Ideas in Theoretical Computer Science' },
    { code: '15-330', name: 'Introduction to Computer Security' },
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
  <title>Changrui (Ryan) Li · CRL</title>
</svelte:head>

{#snippet links(items: Link[])}
  {#each items as item, i (item.label)}{#if i},{/if}
    {#if item.href}
      {@const external = /^https?:/.test(item.href)}
      <a
        href={item.href}
        class={LINK}
        target={external ? '_blank' : undefined}
        rel={external ? 'noreferrer' : undefined}>{item.label}</a
      >
    {:else}{item.label}{/if}
  {/each}
{/snippet}

<main class="min-h-screen p-8 pb-20 page-enter">
  <div class="max-w-3xl mx-auto text-slate-300 leading-relaxed">
    <h1 class="text-3xl font-bold text-white mb-8">Changrui (Ryan) Li</h1>

    <section class="flow-root">
      <img src={PROFILE_PHOTO} alt="Ryan Li" class="float-left w-40 rounded-lg mr-6 mb-4" />
      <div class="space-y-4">
        <p>
          Hello! I'm an undergraduate sophomore in the School of Computer Science at Carnegie Mellon University,
          concentrating in Security and Privacy as well as Machine Learning. I'm interested in where the two meet,
          such as using AI/ML to improve cybersecurity.
        </p>
        <p>
          I'm currently a Teaching Assistant for
          <a href="https://www.andrew.cmu.edu/course/18-330/" class={LINK} target="_blank" rel="noreferrer"
            >15/18-330 Introduction to Computer Security</a
          >, and was formerly a TA for
          <a href="https://www.cs.cmu.edu/~15150/" class={LINK} target="_blank" rel="noreferrer"
            >15-150 Principles of Functional Programming</a
          >. I also conduct research with
          <a href="https://lorrie.cranor.org/" class={LINK} target="_blank" rel="noreferrer">Professor Lorrie Cranor</a>
          at <a href="https://www.cylab.cmu.edu/" class={LINK} target="_blank" rel="noreferrer">CyLab</a> on exactly that
          intersection of AI and Security, using various ML systems to detect phishing and spam SMS messages. In addition, I run hosting and authentication for
          university-wide services as the DevOps Tech Lead at
          <a href="https://scottylabs.org/" class={LINK} target="_blank" rel="noreferrer">ScottyLabs</a>.
        </p>
        <p>
          Away from code, I 3D print upgrades for my dorm and desk, play (and teach others in 98-405!) Arknights, a masterpiece of
          a strategy game, and push for
          <a href="https://www.spiritracingsystems.com/" class={LINK} target="_blank" rel="noreferrer">Spirit</a> in CMU's
          Buggy races.
        </p>
        <!-- data-sveltekit-reload: the PDFs are static files; the client router
             would send them to [...path] and show the 404 page. -->
        <p>
          You can find my <a href="/resume-swe.pdf" class={LINK} data-sveltekit-reload>SWE</a> and
          <a href="/resume-research.pdf" class={LINK} data-sveltekit-reload>Research</a> resume and more
          <a href="/about" class={LINK}>on my about page</a>.
        </p>
      </div>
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
    <h2 class="text-xl font-semibold text-white mb-4">Notable Coursework</h2>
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
