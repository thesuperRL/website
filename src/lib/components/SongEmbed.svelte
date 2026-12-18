<script module lang="ts">
  // Spotify's iFrame API: the only supported way to start an embed from
  // script. The library loads once per page load and announces itself once,
  // so the promise is kept for later mounts (client-side navigation).
  interface Controller {
    play(): void
    destroy(): void
    addListener(event: 'ready', cb: () => void): void
  }
  interface Api {
    createController(el: HTMLElement, opts: { uri: string; width: string; height: number }, cb: (c: Controller) => void): void
  }
  let api: Promise<Api> | undefined
  function spotify(): Promise<Api> {
    return (api ??= new Promise((resolve) => {
      ;(window as unknown as { onSpotifyIframeApiReady: (a: Api) => void }).onSpotifyIframeApiReady = resolve
      const s = document.createElement('script')
      s.src = 'https://open.spotify.com/embed/iframe-api/v1'
      s.async = true
      document.head.appendChild(s)
    }))
  }
</script>

<script lang="ts">
  import { onMount } from 'svelte'

  // Fixed bottom-left Spotify player that starts playing once loaded.
  // Browsers only allow that after the visitor has interacted with the site
  // (a click that navigated here counts); on a cold load it waits for the
  // play button. Pages mount it themselves (never the layout), so leaving
  // the page destroys the player and stops the music: the index page stays
  // silent.
  let { uri }: { uri: string } = $props()

  // The API replaces this inner element with its iframe; the outer one stays
  // Svelte's, so unmounting removes the iframe with it. 80px is Spotify's
  // compact layout, its smallest (half the 152px card would clip it).
  let slot: HTMLDivElement

  onMount(() => {
    let player: Controller | undefined
    let gone = false
    spotify().then((a) => {
      if (gone) return
      a.createController(slot, { uri, width: '100%', height: 80 }, (c) => {
        player = c
        c.addListener('ready', () => c.play())
      })
    })
    return () => {
      gone = true
      player?.destroy()
    }
  })
</script>

<div class="fixed bottom-4 left-4 z-10 w-64 max-w-[calc(100vw-2rem)] h-20 rounded-xl overflow-hidden">
  <div bind:this={slot}></div>
</div>
