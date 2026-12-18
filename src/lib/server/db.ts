import postgres from 'postgres'
import { DATABASE_URL } from '$app/env/private'
import type { GuestGraph } from '#lib/types.ts'

// Postgres for /graph's visitor spaceships only. The pool and tables are set up on first
// use, never at startup, so every other page keeps working when DATABASE_URL
// is unset or the database is down. A failed setup is retried next call.
let sql: postgres.Sql | undefined
let schema: Promise<void> | undefined

async function db(): Promise<postgres.Sql> {
  if (!DATABASE_URL) throw new Error('DATABASE_URL is not set')
  const s = (sql ??= postgres(DATABASE_URL))
  schema ??= createTables(s).catch((e) => {
    schema = undefined
    throw e
  })
  await schema
  return s
}

// Pruning is by hand in psql; deleting a node cascades to its links.
async function createTables(s: postgres.Sql): Promise<void> {
  await s`
    CREATE TABLE IF NOT EXISTS guest_nodes (
      id          TEXT PRIMARY KEY,
      name        TEXT NOT NULL,
      type        TEXT NOT NULL CHECK (type IN ('category', 'page')),
      text        TEXT,
      author      TEXT,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
      edit_token  TEXT NOT NULL
    )
  `
  await s`
    CREATE TABLE IF NOT EXISTS guest_links (
      id      SERIAL PRIMARY KEY,
      source  TEXT NOT NULL REFERENCES guest_nodes(id) ON DELETE CASCADE,
      target  TEXT NOT NULL,
      UNIQUE (source, target)
    )
  `
}

export async function getGuestGraph(): Promise<GuestGraph> {
  const s = await db()
  const nodes = await s<{ id: string; name: string; type: 'category' | 'page'; text: string | null; author: string | null; created_at: Date }[]>`
    SELECT id, name, type, text, author, created_at FROM guest_nodes ORDER BY created_at
  `
  const links = await s<{ source: string; target: string }[]>`SELECT source, target FROM guest_links ORDER BY id`
  return {
    nodes: nodes.map((n) => ({ ...n, created_at: n.created_at.toISOString() })),
    links: [...links]
  }
}

export async function createGuestNode(
  id: string,
  name: string,
  type: 'category' | 'page',
  text: string | null,
  author: string | null,
  editToken: string
): Promise<void> {
  const s = await db()
  await s`
    INSERT INTO guest_nodes (id, name, type, text, author, edit_token)
    VALUES (${id}, ${name}, ${type}, ${text}, ${author}, ${editToken})
  `
}

// False when the token is not the source node's, so only its creator links it,
// when a page asks for CRL (only guest categories hang directly under it), or
// when `toShip` and the target ship does not exist or hangs from the source:
// that edge would close a cycle.
export async function createGuestLink(source: string, target: string, editToken: string, toShip: boolean): Promise<boolean> {
  const s = await db()
  const rows = await s`
    SELECT 1 FROM guest_nodes
    WHERE id = ${source} AND edit_token = ${editToken} AND (${target} <> 'crl' OR type = 'category')
  `
  if (rows.length === 0) return false
  if (toShip) {
    // Every ship the target hangs from, itself included; UNION stops at
    // repeats, so this ends even on bad data.
    const ok = await s`
      WITH RECURSIVE up(id) AS (
        SELECT ${target}::text
        UNION
        SELECT l.target FROM guest_links l JOIN up ON l.source = up.id
      )
      SELECT 1 FROM guest_nodes
      WHERE id = ${target} AND NOT EXISTS (SELECT 1 FROM up WHERE up.id = ${source})
    `
    if (ok.length === 0) return false
  }
  await s`INSERT INTO guest_links (source, target) VALUES (${source}, ${target}) ON CONFLICT DO NOTHING`
  return true
}

// Deletes a node (its links cascade) for whoever holds its edit token, which
// is only ever its creator, while they are still on the page. False when the
// id and token do not match.
export async function deleteGuestNode(id: string, editToken: string): Promise<boolean> {
  const s = await db()
  const rows = await s`DELETE FROM guest_nodes WHERE id = ${id} AND edit_token = ${editToken} RETURNING 1`
  return rows.length > 0
}
