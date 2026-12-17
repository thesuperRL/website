// Keeps every image a vault note uses in an `images/` folder beside that
// note, the same place Obsidian puts new pastes (.obsidian/app.json sets
// attachmentFolderPath to "./images"). Embeds need no rewriting: Obsidian and
// vault.ts both resolve a bare `![[name.png]]` wherever the file lives.
//   node scripts/vault-images.ts         list misplaced or missing images; exit 1 if any
//   node scripts/vault-images.ts --fix   move (or, if several folders use one, copy) them into place
import fs from 'node:fs'
import path from 'node:path'

const VAULT = path.join(process.cwd(), 'website-slash-blog')
const IMAGE = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i
// `![[x.png]]`, `![[x.png|600]]`, and frontmatter's `image: "[[x.png]]"`
const WIKILINK = /!?\[\[([^\]|#]+)(?:\|[^\]]*)?\]\]/g
const fix = process.argv.includes('--fix')

// Every file in the vault, skipping dot folders (.obsidian, .trash).
function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.name.startsWith('.') ? [] : e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]
  )
}

const files = walk(VAULT)
const images = files.filter((f) => IMAGE.test(f))
const rel = (f: string) => path.relative(VAULT, f)
const problems: string[] = []
// image file -> every `images/` folder whose notes use it
const homes = new Map<string, Set<string>>()
// images some note already uses from where they sit; never deleted
const inPlace = new Set<string>()

for (const note of files.filter((f) => f.endsWith('.md'))) {
  const home = path.join(path.dirname(note), 'images')
  for (const [, raw] of fs.readFileSync(note, 'utf8').matchAll(WIKILINK)) {
    const name = raw.trim()
    if (!IMAGE.test(name)) continue
    // A link names a vault path or just a file name; prefer the copy already in place.
    const found = images.filter((i) => rel(i) === name || rel(i).endsWith('/' + name))
    const src = found.find((i) => path.dirname(i) === home) ?? found[0]
    if (!src) problems.push(`missing: ${rel(note)} embeds ${name}`)
    else if (path.dirname(src) === home) inPlace.add(src)
    else homes.set(src, (homes.get(src) ?? new Set()).add(home))
  }
}

for (const [src, dirs] of homes) {
  for (const dir of dirs) {
    if (!fix) {
      problems.push(`misplaced: ${rel(src)} belongs in ${rel(dir)}/`)
      continue
    }
    fs.mkdirSync(dir, { recursive: true })
    // EXCL: a different image with the same name already there throws instead of being overwritten
    fs.copyFileSync(src, path.join(dir, path.basename(src)), fs.constants.COPYFILE_EXCL)
    console.log(`moved: ${rel(src)} -> ${rel(dir)}/`)
  }
  // Still used where it sits (another note's images/ folder)? Then it was copied, not moved.
  if (fix && !inPlace.has(src)) fs.rmSync(src)
}

for (const p of problems) console.error(p)
if (problems.length) {
  if (!fix) console.error('run `npm run format:notes` to move misplaced images')
  process.exit(1)
}
