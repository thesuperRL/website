import { hash } from '#lib/pixel.ts'

// Pixel-art spaceships for visitor ("guest") nodes on /make-my-graph.
//
// A sprite is `rows` of equal-length strings, top to bottom, nose pointing up;
// '.' is transparent and every other char is looked up in `palette`. Ships are
// drawn left-right symmetric, so each is written as its left half up to and
// including the centre column and mirrored by `ship()`.
//
// paintShip runs for every guest node on every frame, so each sprite is
// rasterised once into a tiny offscreen canvas (1 px per sprite pixel) and then
// blitted with one scaled drawImage and smoothing off: crisp pixels at any zoom
// for the cost of a single draw call instead of a fillRect per pixel.

export interface Ship {
  name: string
  rows: string[]
  palette: Record<string, string>
}

// h hull, s hull shadow, c cockpit, a accent stripe, e engine glow
const COCKPIT = '#7fe8ff'
const ENGINE = '#ffb347'

function ship(name: string, hull: string, shadow: string, accent: string, half: string[]): Ship {
  return {
    name,
    rows: half.map((r) => r + [...r.slice(0, -1)].reverse().join('')),
    palette: { h: hull, s: shadow, c: COCKPIT, a: accent, e: ENGINE }
  }
}

export const SHIPS: Ship[] = [
  ship('Arrowhead', '#c8d0e0', '#7a8499', '#ff4d6d', [
    '......h',
    '......h',
    '.....hc',
    '.....hc',
    '....hhh',
    '...hahh',
    '..hhahh',
    '.hhsahh',
    'hhssahh',
    'hs..shh',
    '.....ee',
    '......e'
  ]),
  ship('Delta', '#b8c4d6', '#6c7a90', '#ffd23f', [
    '.......c',
    '......hc',
    '......hh',
    '.....hhh',
    '....hhah',
    '...hhahh',
    '..hhahhh',
    '.hhahhhh',
    'hssssssh',
    '....ee..'
  ]),
  ship('Shuttle', '#eef2f8', '#9aa6b8', '#3d7bff', [
    '.....h',
    '....hh',
    '....hc',
    '....hc',
    '....hh',
    '....hh',
    '....ah',
    '....ah',
    '...hhh',
    '..hhhh',
    '.hhhhh',
    'hhsshh',
    'hs.shh',
    '...ee.',
    '...e..'
  ]),
  ship('Saucer', '#a9b8c9', '#64738a', '#7dff6a', [
    '.....hc',
    '....hcc',
    '...hccc',
    '.hhhhhh',
    'haahaah',
    'hhhhhhh',
    '.ssssss',
    '..se.se',
    '...e..e'
  ]),
  ship('Twin-Boom', '#c4ccd8', '#727d92', '#ff8c42', [
    '.h....c',
    '.h...hc',
    '.h...hh',
    'hah..hh',
    'hah.hhh',
    'hahhhhh',
    'hahhahh',
    'hah.hhh',
    'hah..s.',
    'hah....',
    'hsh....',
    '.e.....',
    '.e.....'
  ]),
  ship('Rocket', '#f2f2f2', '#a8aeb8', '#ff3b3b', [
    '....a',
    '...aa',
    '...hh',
    '...hc',
    '..hhc',
    '..hhh',
    '..hah',
    '..hah',
    '..hhh',
    '.hhhh',
    'hahhh',
    'ha.hs',
    'h..se',
    '...ee',
    '....e'
  ]),
  ship('Interceptor', '#bcc6d4', '#6e7a8e', '#c86bff', [
    '.......h',
    '.......h',
    '......hc',
    '......hc',
    '.....hhh',
    'h...hhah',
    'ha.hhhah',
    'hahhhhah',
    'hhhs.hhh',
    's...s.hs',
    '......e.'
  ]),
  ship('Cruiser', '#9fb0c4', '#5c6a80', '#ffe066', [
    '.....hh',
    '....hhc',
    '....hhc',
    '...hhhh',
    '...haha',
    '..hhhhh',
    '..hahah',
    '.hhhhhh',
    'hhhaaha',
    'hshhhhh',
    'hshhhhh',
    'hhsssss',
    '.hh.hhh',
    '.e...e.',
    '.e...e.'
  ]),
  ship('Scout Pod', '#d8dee8', '#8a94a6', '#4dffd2', [
    '...hh',
    '..hcc',
    '.hhcc',
    '.hhhh',
    'hahhh',
    'hhshh',
    'h.ss.',
    '..e..',
    '..e..'
  ]),
  ship('Beetle', '#6fd66f', '#3c8a46', '#ffef7a', [
    '....h..',
    '...hhh.',
    '..hhhcc',
    '.hhaahh',
    '.hahhah',
    'hhahhah',
    'hhahhah',
    '.hahhah',
    '.hhaah.',
    '..hhhs.',
    '...ee..'
  ]),
  ship('Manta', '#5fa8d3', '#33658a', '#ff6ad5', [
    '....h...',
    '....hhhc',
    '....hhhh',
    '..hhhhah',
    'hhhhhahh',
    '.hhhahhh',
    '...ssshh',
    '......ss',
    '.....e.s',
    '.......s',
    '.......s'
  ]),
  ship('Trident', '#c9cfdb', '#76809a', '#00c2ff', [
    'h.....h',
    'h.....h',
    'h....hc',
    'h....hc',
    'ha...hh',
    'hah.hhh',
    'hahhhah',
    '.hhhhah',
    '..hhhhh',
    '...hshh',
    '....ss.',
    '.....ee',
    '......e'
  ]),
  ship('Ring', '#b4bfd0', '#6a768c', '#ff9f1c', [
    '....aaa',
    '..aa..h',
    '.a...hc',
    '.a...hc',
    'a....hh',
    'a..hhhh',
    'a.hhhhh',
    'a....hh',
    'a....hs',
    '.a...h.',
    '.a...s.',
    '..aa.e.',
    '....aaa'
  ]),
  ship('Needle', '#e4e8ef', '#9098a8', '#a0ff3d', [
    '....h',
    '....c',
    '....c',
    '...hh',
    '...hh',
    '...ha',
    '...ha',
    '...hh',
    '..hhh',
    '.h.hh',
    'h..hh',
    '...hs',
    '...ss',
    '...ee',
    '....e'
  ]),
  ship('Bomber', '#8e9aaf', '#56617a', '#ff5e5b', [
    '......hh',
    '.....hcc',
    '....hhhh',
    '..hhhhhh',
    'hhhahhhh',
    'hhaahhah',
    'hssshhah',
    '.s..hhhh',
    '....ssss',
    '.....e.e',
    '.....e..'
  ]),
  ship('Freighter', '#c2b49a', '#7d705a', '#29e7cd', [
    '....hh',
    '...hcc',
    '...hhh',
    '.hhhhh',
    '.haaah',
    '.hhhhh',
    '.haaah',
    '.hhhhh',
    '.haaah',
    '.hhhhh',
    'hhsshh',
    'h..sss',
    '...e.e'
  ]),
  ship('Star-Dart', '#f0e6ff', '#9b8fb8', '#ff2e97', [
    '......h',
    '......h',
    '.....hc',
    '.....hc',
    '....hhh',
    '...hhah',
    'hhhhaah',
    '...hhah',
    '....hhh',
    '.....hs',
    '.....s.',
    '....e.e',
    '......e'
  ]),
  ship('Lander', '#d6c9e8', '#857a99', '#ffc300', [
    '...hhh',
    '..hccc',
    '..hccc',
    '.hhhhh',
    'hhahah',
    'hhhhhh',
    '.ssshs',
    '.s..ee',
    's...e.',
    's.....',
    'hh....'
  ]),
  ship('Hammerhead', '#a3b5c7', '#5e7085', '#ff7b00', [
    '.hhhhhh',
    'cahhhhh',
    '.hh..hh',
    '.....hh',
    '.....ah',
    '.....hh',
    '....hhh',
    '...hhah',
    '..hhhah',
    '..h.hhh',
    '.....ss',
    '....e.e',
    '......e'
  ]),
  ship('Swallowtail', '#cfe3f0', '#7d96a8', '#7b5cff', [
    '......h',
    '.....hc',
    '.....hc',
    '.....hh',
    '....hah',
    '...hhah',
    '..hhhhs',
    '.hhhs.e',
    'hhhs...',
    'hha....',
    'ha.....',
    'a......'
  ])
]

const sprites = new WeakMap<Ship, HTMLCanvasElement>()

function sprite(ship: Ship): HTMLCanvasElement {
  let canvas = sprites.get(ship)
  if (canvas) return canvas
  canvas = document.createElement('canvas')
  canvas.width = ship.rows[0].length
  canvas.height = ship.rows.length
  const g = canvas.getContext('2d')!
  ship.rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] === '.') continue
      g.fillStyle = ship.palette[row[x]]
      g.fillRect(x, y, 1, 1)
    }
  })
  sprites.set(ship, canvas)
  return canvas
}

// Same guest id, same ship, every visit.
export function shipFor(id: string): Ship {
  return SHIPS[hash(id) % SHIPS.length]
}

// Centred on (x, y); the larger sprite dimension spans `size` units of the
// current transform, aspect ratio kept.
export function paintShip(ctx: CanvasRenderingContext2D, ship: Ship, x: number, y: number, size: number): void {
  const img = sprite(ship)
  const scale = size / Math.max(img.width, img.height)
  const w = img.width * scale
  const h = img.height * scale
  ctx.save()
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(img, x - w / 2, y - h / 2, w, h)
  ctx.restore()
}
