// Guest-node spaceship sprites: well-formed, symmetric, distinct, and
// shipFor spreads ids across the fleet. Run: node --test tests/
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SHIPS, shipFor } from '#lib/spaceships.ts'

test('20 uniquely named, distinct ships', () => {
  assert.equal(SHIPS.length, 20)
  assert.equal(new Set(SHIPS.map((s) => s.name)).size, 20)
  assert.equal(new Set(SHIPS.map((s) => s.rows.join('\n'))).size, 20)
})

test('sprites are well-formed and symmetric', () => {
  for (const { name, rows, palette } of SHIPS) {
    assert.ok(rows.length >= 9 && rows.length <= 15, `${name} height ${rows.length}`)
    const width = rows[0].length
    assert.ok(width >= 9 && width <= 15, `${name} width ${width}`)
    for (const row of rows) {
      assert.equal(row.length, width, `${name} row ${row}`)
      assert.equal([...row].reverse().join(''), row, `${name} asymmetric row ${row}`)
      for (const ch of row) if (ch !== '.') assert.ok(ch in palette, `${name} no colour for ${ch}`)
    }
    for (const color of Object.values(palette)) assert.match(color, /^#[0-9a-f]{6}$/i, name)
  }
})

test('shipFor is deterministic and spreads ids', () => {
  assert.equal(shipFor('guest-42'), shipFor('guest-42'))
  const used = new Set(Array.from({ length: 200 }, (_, i) => shipFor(`guest-${i}`)))
  assert.ok(used.size >= 15, `only ${used.size} ships used`)
})
