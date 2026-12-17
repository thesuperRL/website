<script lang="ts">
  // Renders a prominent external-link card with the destination site's favicon.
  // Used by pages with type: link in their frontmatter.
  let { href }: { href: string } = $props()

  let host = $derived.by(() => {
    try {
      return new URL(href).hostname
    } catch {
      return href
    }
  })
</script>

<a
  {href}
  target="_blank"
  rel="noopener noreferrer"
  class="flex items-center gap-3 px-4 py-3 rounded-xl bg-void-900 border border-void-700 hover:border-violet-500 transition-colors group w-fit mb-8"
>
  <img
    src={`https://${host}/favicon.ico`}
    alt=""
    width="20"
    height="20"
    class="w-5 h-5 rounded-sm shrink-0"
    onerror={(e) => {
      ;(e.currentTarget as HTMLImageElement).style.display = 'none'
    }}
  />
  <span class="text-slate-300 group-hover:text-violet-300 text-sm transition-colors">{host}</span>
  <!-- external link arrow -->
  <svg
    viewBox="0 0 20 20"
    fill="currentColor"
    class="w-3.5 h-3.5 text-slate-500 group-hover:text-violet-400 shrink-0 transition-colors"
    aria-hidden="true"
  >
    <path d="M4.25 5.5a.75.75 0 00-.75.75v8.5c0 .414.336.75.75.75h8.5a.75.75 0 00.75-.75v-4a.75.75 0 011.5 0v4A2.25 2.25 0 0113 17.5H4.25A2.25 2.25 0 012 15.25V6.25a2.25 2.25 0 012.25-2.25H10a.75.75 0 010 1.5H4.25z" />
    <path d="M6.194 12.753a.75.75 0 001.06.053L16.5 4.44v2.81a.75.75 0 001.5 0v-4.5a.75.75 0 00-.75-.75h-4.5a.75.75 0 000 1.5h2.553l-9.056 8.194a.75.75 0 00-.053 1.06z" />
  </svg>
</a>
