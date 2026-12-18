// Visitor text on /graph's spaceships is untrusted: renderGuestMarkdown must strip
// script vectors but keep markdown, math and code highlighting.
// Run: node --test tests/
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { renderGuestMarkdown } from '#lib/server/markdown.ts'

test('raw HTML, javascript: links, handlers and images are stripped', async () => {
  const html = await renderGuestMarkdown(
    // A line starting with <script> is one HTML block to its end, so it is on its own line.
    '<script>alert(1)</script>\n\n**bold** <img src=x onerror=alert(1)> [click](javascript:alert(1)) ![t](https://evil.example/t.png)'
  )
  assert.match(html, /<strong>bold<\/strong>/)
  for (const bad of ['<script', 'onerror', 'javascript:', '<img', 'evil.example']) {
    assert.ok(!html.includes(bad), `${bad} in ${html}`)
  }
})

test('math and code still render', async () => {
  const html = await renderGuestMarkdown('$x^2$\n\n```js\nconst a = 1\n```')
  assert.match(html, /class="katex"/)
  assert.match(html, /style="height:/) // KaTeX layout survives: sanitize runs before it
  assert.match(html, /class="hljs-keyword"/)
})
