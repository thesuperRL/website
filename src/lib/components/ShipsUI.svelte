<script lang="ts">
  import type { Ships } from '#lib/ships.svelte.ts'

  // Overlays for /graph's spaceships: the launch hint, the dock / Done bar,
  // toasts, the launch form, and a ship's detail panel. All state lives in
  // the Ships controller.
  let { ships }: { ships: Ships } = $props()

  const BTN = 'rounded bg-void-800 border border-void-700 px-2 py-1 hover:border-violet-500'
</script>

{#if ships.on && !ships.pendingId && ships.mode === 'view'}
  <p
    class="fixed top-4 left-4 z-10 rounded-lg bg-void-900/80 border border-void-700 px-3 py-2 text-xs text-slate-300 select-none"
  >
    Click empty space to launch a spaceship
  </p>
{/if}

{#if ships.pendingId}
  <div
    class="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 rounded-lg bg-void-900/90 border border-void-700 px-4 py-2 text-sm text-slate-300"
  >
    {#if ships.mode === 'linking'}
      <span class="text-amber-400">Click a ringed node to dock to it</span>
      <button onclick={() => (ships.mode = 'view')} class={BTN}>Stop</button>
    {:else if ships.warnUnattached}
      <span class="text-red-400">Unattached ships get destroyed. Dock it, or confirm to destroy yours.</span>
      <button onclick={() => (ships.mode = 'linking')} class={BTN}>Dock</button>
    {:else}
      <span>Your ship is launched</span>
      <button onclick={() => (ships.mode = 'linking')} class={BTN}>Dock</button>
    {/if}
    <button
      onclick={() => ships.finish()}
      class="rounded bg-void-800 border px-2 py-1 {ships.warnUnattached
        ? 'border-red-500 text-red-300 hover:border-red-400'
        : 'border-void-700 hover:border-violet-500'}"
    >
      {ships.warnUnattached ? 'Destroy it' : 'Done'}
    </button>
  </div>
{/if}

{#if ships.toast}
  <div
    class="fixed bottom-16 left-1/2 -translate-x-1/2 z-30 rounded-lg bg-void-900/90 border border-void-700 px-3 py-2 text-sm text-red-400"
  >
    {ships.toast}
  </div>
{/if}

{#if ships.mode === 'placing'}
  <div
    role="dialog"
    aria-modal="true"
    aria-labelledby="new-ship-title"
    class="fixed inset-0 z-40 flex items-center justify-center bg-black/50"
  >
    <form
      onsubmit={(e) => ships.submit(e)}
      class="bg-void-900 border border-void-700 rounded-xl p-6 w-96 max-w-[90vw] flex flex-col gap-4 text-sm text-slate-300"
    >
      <h2 id="new-ship-title" class="text-slate-100 font-semibold">New spaceship</h2>
      {#if ships.form.error}<p class="text-red-400">{ships.form.error}</p>{/if}
      <label class="flex flex-col gap-1">
        Name
        <input
          bind:value={ships.form.name}
          maxlength="60"
          required
          class="rounded bg-void-800 border border-void-700 px-2 py-1 text-slate-100"
        />
      </label>
      <fieldset class="flex gap-4">
        <legend class="sr-only">Type</legend>
        <label><input type="radio" bind:group={ships.form.type} value="page" class="accent-violet-500" /> Page</label>
        <label><input type="radio" bind:group={ships.form.type} value="category" class="accent-violet-500" /> Category</label>
      </fieldset>
      {#if ships.form.type === 'page'}
        <label class="flex flex-col gap-1">
          Text (markdown, optional)
          <textarea
            bind:value={ships.form.text}
            maxlength="2000"
            rows="5"
            class="rounded bg-void-800 border border-void-700 px-2 py-1 text-slate-100"
          ></textarea>
        </label>
      {/if}
      <label class="flex flex-col gap-1">
        Your name (optional)
        <input
          bind:value={ships.form.author}
          maxlength="40"
          placeholder="anonymous"
          class="rounded bg-void-800 border border-void-700 px-2 py-1 text-slate-100"
        />
      </label>
      <div class="flex justify-end gap-3">
        <button type="button" onclick={() => (ships.mode = 'view')} class="{BTN} px-3">Cancel</button>
        <button
          type="submit"
          disabled={ships.submitting}
          class="rounded bg-violet-600 px-3 py-1 text-white hover:bg-violet-500 disabled:opacity-50"
        >
          Launch
        </button>
      </div>
    </form>
  </div>
{/if}

{#if ships.panel}
  <aside
    class="fixed right-0 top-0 h-full w-72 z-20 bg-void-900/95 border-l border-void-700 flex flex-col p-5 gap-4 overflow-y-auto"
  >
    <div class="flex justify-between items-start gap-2">
      <h2 class="text-slate-100 font-semibold break-words">{ships.panel.name}</h2>
      <button onclick={() => (ships.panel = null)} aria-label="Close" class="text-slate-500 hover:text-slate-200">&times;</button>
    </div>
    <!-- author is plain text, never {@html} -->
    {#if ships.panel.author}<p class="text-slate-400 text-xs">by {ships.panel.author}</p>{/if}
    <!-- text was rendered and sanitized server-side (renderGuestMarkdown) -->
    {#if ships.panel.text}<div class="prose prose-invert prose-sm">{@html ships.panel.text}</div>{/if}
  </aside>
{/if}
