// Multi-parent hierarchy: `parents:` frontmatter -> DAG links (cycles
// dropped) -> contracted view and radial seed. Run: node --test tests/
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { contract, seedRadial } from '#lib/graphLayout.ts'

// vault.ts reads `<cwd>/website-slash-blog` when it loads, so build a fixture
// vault in a temp dir and import it from there.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vault-'))
const note = (rel: string, fm: string) => {
  const full = path.join(dir, 'website-slash-blog', rel)
  fs.mkdirSync(path.dirname(full), { recursive: true })
  fs.writeFileSync(full, `---\n${fm}\n---\nbody\n`)
}
note('A/hub.md', 'alias: Hub')
note('A/a1.md', 'parents: ["[[B/b1]]"]') // b1 -> a1 ...
note('B/b1.md', 'parents: ["[[a1]]"]') //    ... a1 -> b1 would close a cycle: dropped
note('B/shared.md', 'parents: [A, "[[Hub]]", A]') // folder + note, duplicate ignored
note('B/nested.md', 'parents: [[hub]]') // unquoted YAML link, still a note
process.chdir(dir)
const { buildGraphData, getCategories, adoptedFiles } = await import('#lib/server/vault.ts')

const data = buildGraphData(getCategories())
const edges = data.links.map((l) => `${l.source} > ${l.target}`)

test('extra parents become links; a cycle-closing link is dropped', () => {
  assert.ok(edges.includes('file-/b/b1 > file-/a/a1'))
  assert.ok(!edges.includes('file-/a/a1 > file-/b/b1'))
  assert.equal(edges.filter((e) => e === 'cat-/a > file-/b/shared').length, 1)
  assert.ok(edges.includes('file-/a/hub > file-/b/shared'))
  assert.ok(edges.includes('file-/a/hub > file-/b/nested'))
})

test('a folder listing includes notes adopted from elsewhere', () => {
  const a = getCategories().find((c) => c.slug === 'a')!
  assert.deepEqual(adoptedFiles(a).map((f) => f.slug), ['shared'])
})

test('contract links a page to every top-level category above it', () => {
  const c = contract(structuredClone(data))
  const into = c.links.filter((l) => l.target === 'file-/b/shared').map((l) => l.source).sort()
  assert.deepEqual(into, ['cat-/a', 'cat-/b'])
})

test('seed: depth is one past the deepest parent; every node placed', () => {
  const seeded = seedRadial(structuredClone(data), 100)
  const byId = new Map(seeded.nodes.map((n) => [n.id, n]))
  for (const n of seeded.nodes) {
    if (n.id === 'crl') continue
    const parents = seeded.links.filter((l) => l.target === n.id).map((l) => byId.get(l.source)!.depth!)
    assert.equal(n.depth, 1 + Math.max(...parents), n.id)
    assert.ok(Number.isFinite(n.x) && Number.isFinite(n.y), n.id)
  }
  // a1 sits under A (depth 1) and b1 (depth 2), so it lands on ring 3.
  assert.equal(byId.get('file-/a/a1')!.depth, 3)
})
