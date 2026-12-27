import { afterEach, beforeEach, expect, test } from 'bun:test'
import { Database } from 'bun:sqlite'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApp } from '../server/index'
import { Store } from '../server/store'

const day = 86_400_000
let dir: string
let file: string
let now: number
let store: Store

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'sh-ttl-'))
  file = join(dir, 'table.sqlite')
  now = 1_800_000_000_000
  store = new Store(file, () => now)
})

afterEach(() => {
  store.close()
  rmSync(dir, { recursive: true, force: true })
})

function counts() {
  const db = new Database(file, { readonly: true })
  try {
    return db
      .query(
        `
      SELECT (SELECT count(*) FROM players) AS players,
             (SELECT count(*) FROM receipts) AS receipts,
             (SELECT count(*) FROM rooms) AS rooms
    `,
      )
      .get()
  } finally {
    db.close()
  }
}

function register(name: string) {
  const token = store.read().newToken!
  store.submit(token, { key: crypto.randomUUID(), action: { type: 'name', name } })
  return token
}

test('anonymous polls are stateless until a valid name is committed', async () => {
  const app = createApp(store)
  for (let i = 0; i < 20; i++) {
    expect((await app.request('/api/state')).status).toBe(200)
  }
  const { newToken: token, state } = store.read()
  const body = { key: crypto.randomUUID(), action: { type: 'name', name: 'Ada' } }
  expect(store.read(token)).toEqual({ newToken: undefined, state })
  expect(() => store.submit('x' + token, body)).toThrow()
  expect(() => store.submit(token, { ...body, action: { type: 'name', name: ' ' } })).toThrow()
  expect(() => store.submit(token, { ...body, action: { type: 'create', name: 'Room' } })).toThrow()
  expect(counts()).toEqual({ players: 0, receipts: 0, rooms: 0 })
  expect(store.submit(token, body).me.id).toBe(state!.me.id)
  expect(store.submit(token, body).me.name).toBe('Ada')
  expect(counts()).toEqual({ players: 1, receipts: 1, rooms: 0 })
  const expired = store.read().newToken
  now += day
  expect(() => store.submit(expired, body)).toThrow()
  expect(store.read(expired).newToken).toBeString()
  expect(store.read(token).state!.me.name).toBe('Ada')
})

test('unchanged host polls keep a room live, guest polls alone do not', () => {
  const host = register('Ada')
  const guest = store.startAI('Bot').token
  const room = store.submit(host, {
    key: crypto.randomUUID(),
    action: { type: 'create', name: 'Club' },
  }).room!
  now += day / 2
  const join = { key: crypto.randomUUID(), action: { type: 'join', id: room.id } }
  const joined = store.submit(guest, join, 'mcp').room!
  expect(store.read(host, room.id, joined.version).state).toBeNull()
  now += day / 2
  store.cleanup()
  expect(counts()).toEqual({ players: 2, receipts: 1, rooms: 1 })
  expect(store.submit(guest, join, 'mcp').room).toEqual(joined)
  now += day / 2
  expect(store.readAI(guest).room).toEqual(joined)
  store.cleanup()
  expect(counts()).toEqual({ players: 2, receipts: 0, rooms: 0 })
  expect(store.readAI(guest).room).toBeNull()
  expect(store.read(host).state!.me.name).toBe('Ada')
})

test('cleanup preserves seats in an active room and removes dormant browser and AI sessions', () => {
  const idleBrowser = register('Idle')
  const idleAI = store.startAI('Old').token
  const host = store.startAI('Bot').token
  const guest = register('Ada')
  const room = store.submit(
    host,
    { key: crypto.randomUUID(), action: { type: 'create', name: 'Club' } },
    'mcp',
  ).room!
  store.submit(guest, { key: crypto.randomUUID(), action: { type: 'join', id: room.id } })
  for (let i = 0; i < 60; i++) {
    now += day / 2
    store.readAI(host)
    store.cleanup()
  }
  expect(counts()).toEqual({ players: 2, receipts: 0, rooms: 1 })
  expect(store.read(guest).state!.room!.count).toBe(2)
  expect(store.read(idleBrowser).state!.me.name).toBe('')
  expect(() => store.readAI(idleAI)).toThrow()
})

test('legacy rows get a single grace period even if the server restarts', () => {
  store.close()
  file = join(dir, 'legacy.sqlite')
  const db = new Database(file)
  db.exec(`
    CREATE TABLE rooms (id TEXT PRIMARY KEY, name TEXT, hostId TEXT, version INTEGER, game TEXT);
    CREATE TABLE players (
      id TEXT PRIMARY KEY, tokenHash TEXT UNIQUE, name TEXT,
      roomId TEXT REFERENCES rooms(id) ON DELETE SET NULL, seat INTEGER
    );
    CREATE TABLE receipts (
      player TEXT REFERENCES players(id), key TEXT, digest TEXT, PRIMARY KEY (player, key)
    ) WITHOUT ROWID;
    INSERT INTO rooms VALUES ('club', 'Club', 'host', 1, NULL);
    INSERT INTO players VALUES ('host', 'hash', 'Ada', 'club', 0);
    INSERT INTO receipts VALUES ('host', 'request', 'digest');
  `)
  db.close()
  store = new Store(file, () => now)
  now += day - 1
  store.cleanup()
  expect(counts()).toEqual({ players: 1, receipts: 1, rooms: 1 })
  store.close()
  now++
  store = new Store(file, () => now)
  store.cleanup()
  expect(counts()).toEqual({ players: 1, receipts: 0, rooms: 0 })
  now += 29 * day
  store.cleanup()
  expect(counts()).toEqual({ players: 0, receipts: 0, rooms: 0 })
})
