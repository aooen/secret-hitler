import { afterEach, beforeEach, expect, test } from 'bun:test'
import { Database } from 'bun:sqlite'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApp } from '../server/index'
import { mcpConfig } from '../server/config'
import { Store } from '../server/store'
import { defaultModes } from '../shared/modes'
import type { Snapshot } from '../shared/types'

const endpoint = '/hitler/mcp'
const auth = { enabled: true, apiKey: 'integration-test-key' }
const headers = {
  Authorization: 'Bearer ' + auth.apiKey,
  Accept: 'application/json, text/event-stream',
  'Content-Type': 'application/json',
}
let app: ReturnType<typeof createApp>
let store: Store

beforeEach(() => {
  store = new Store(':memory:')
  app = createApp(store, '/hitler', auth)
})
afterEach(() => store.close())

async function rpc(method: string, params: object = {}, language = 'ko-KR') {
  const response = await app.request(endpoint, {
    method: 'POST',
    headers: { ...headers, 'Accept-Language': language },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  })
  expect(response.status).toBe(200)
  expect(response.headers.get('cache-control')).toContain('no-store')
  expect(response.headers.get('set-cookie')).toBeNull()
  expect(response.headers.get('vary')).toContain('Accept-Language')
  expect(response.headers.get('content-language')).toBe(language.slice(0, 2))
  const packet = (await response.json()) as {
    result: {
      isError?: boolean
      structuredContent?: object
      content?: { text: string }[]
      tools?: { name: string; description: string }[]
    }
  }
  return packet.result
}

type View = Snapshot & { revision: string; availableTools: string[]; modeNotices: string[] }
async function call<T = View>(name: string, args: object) {
  const result = await rpc('tools/call', { name, arguments: args })
  expect(result.isError, name).not.toBe(true)
  expect(JSON.parse(result.content![0].text)).toEqual(result.structuredContent!)
  return result.structuredContent as T
}
async function reject(name: string, args: object) {
  const result = await rpc('tools/call', { name, arguments: args })
  expect(result.isError).toBe(true)
  expect(result.structuredContent).toBeUndefined()
}
const start = (name: string) => call<View & { token: string }>('start_session', { name })

test('MCP localizes tool descriptions and errors per request without changing tool names', async () => {
  const [en, ko] = await Promise.all(['en-US', 'ko-KR'].map((lang) => rpc('tools/list', {}, lang)))
  expect(en.tools!.map((t) => t.name)).toEqual(ko.tools!.map((t) => t.name))
  for (const tool of en.tools!) {
    expect(tool.description).toMatch(/[a-z]/i)
    expect(tool.description).not.toMatch(/[가-힣]|^mcp\./)
  }
  for (const tool of ko.tools!) expect(tool.description).toMatch(/[가-힣]/)

  const { token } = await start('AI')
  const command = { name: 'start_game', arguments: { token, revision: 'invalid' } }
  const [english, korean] = await Promise.all(
    ['en-US', 'ko-KR'].map((lang) => rpc('tools/call', command, lang)),
  )
  expect(english.content![0].text).toContain('Use the revision')
  expect(korean.content![0].text).toContain('revision을 사용')
})

test('MCP is opt-in, scoped to BASE_PATH and authenticated on every request', async () => {
  expect(mcpConfig({}).enabled).toBe(false)
  expect(mcpConfig({ MCP_ENABLED: 'false', MCP_API_KEY: 'unused' }).enabled).toBe(false)
  expect(mcpConfig({ MCP_ENABLED: 'true', MCP_API_KEY: auth.apiKey })).toEqual(auth)
  const disabled = createApp(store, '/hitler', { enabled: false, apiKey: auth.apiKey })
  expect((await disabled.request(endpoint, { method: 'POST', headers })).status).toBe(404)
  expect(() => createApp(store, '/', { enabled: true, apiKey: ' ' })).toThrow('MCP_API_KEY')
  expect((await app.request('/mcp', { method: 'POST', headers })).status).toBe(404)
  for (const Authorization of ['', 'Basic abc', 'Bearer not-the-key']) {
    const response = await app.request(endpoint, { method: 'POST', headers: { ...headers, Authorization } })
    expect(response.status).toBe(401)
    expect(response.headers.get('www-authenticate')).toContain('Bearer')
    expect(await response.text()).not.toContain(auth.apiKey)
  }
  expect((await app.request(endpoint, { headers })).status).toBe(405)
  expect(
    (await app.request(endpoint, { method: 'POST', headers: { ...headers, Origin: 'https://other.test' } }))
      .status,
  ).toBe(403)
  const { tools } = await rpc('tools/list')
  expect(tools!.map((t) => t.name).sort()).toEqual(
    [
      'start_session',
      'end_session',
      'get_state',
      'set_name',
      'create_room',
      'join_room',
      'leave_room',
      'start_game',
      'kick_player',
      'reorder_seats',
      'select_first_president',
      'nominate_chancellor',
      'vote',
      'discard_policy',
      'enact_policy',
      'request_veto',
      'resolve_veto',
      'use_power',
      'acknowledge',
      'next_round',
      'reset_game',
      'set_balance_modes',
      'audit_government',
      'submit_inquiry',
      'countersign_order',
      'submit_minutes',
    ].sort(),
  )
})

test('only the lobby host configures independent modes, announced to every MCP player', async () => {
  const host = await start('방장')
  const bots = await Promise.all(['가', '나', '다', '라'].map(start))
  const created = await call('create_room', { token: host.token, name: '실험' })
  expect(created.room!.modes).toEqual(defaultModes)
  for (const { token } of bots) await call('join_room', { token, id: created.room!.id })
  let state = await call('get_state', { token: host.token })
  const modes = { secretHitler: true, publicLiberal: true }
  await reject('set_balance_modes', { token: bots[0].token, revision: state.revision, ...modes })
  await reject('set_balance_modes', {
    token: host.token,
    revision: state.revision,
    ...modes,
    secretHitler: 'false',
  })
  for (const flags of [{ ...modes, publicLiberal: false }, { ...modes, secretHitler: false }, modes]) {
    state = await call('set_balance_modes', { token: host.token, revision: state.revision, ...flags })
    expect(state.room!.modes).toEqual({ ...defaultModes, ...flags })
  }
  state = await call('set_balance_modes', { token: host.token, revision: state.revision, secretBallot: true })
  const started = await call('start_game', { token: host.token, revision: state.revision })
  expect(started.availableTools).not.toContain('set_balance_modes')
  await reject('set_balance_modes', { token: host.token, revision: started.revision, ...modes })
  for (const { token } of bots) {
    const snapshot = await call('get_state', { token })
    expect(snapshot.modeNotices).toHaveLength(3)
    expect(snapshot.room!.game!.modes).toEqual({ ...defaultModes, ...modes, secretBallot: true })
    expect(snapshot.room!.game!.role).toBeNull()
  }
})

test('only the host can draw once and confirm an early return to the same lobby', async () => {
  let now = 0
  store.close()
  store = new Store(':memory:', () => now)
  app = createApp(store, '/hitler', auth)
  const { token } = await start('방장')
  const { room } = await call('create_room', { token, name: '추첨' })
  const guests = await Promise.all(['가', '나', '다', '라'].map(start))
  for (const guest of guests) await call('join_room', { token: guest.token, id: room!.id })
  const initial = await call('get_state', { token })
  const lobby = await call('set_balance_modes', { token, revision: initial.revision, secretBallot: true })
  await call('start_game', { token, revision: lobby.revision })
  now = 10001
  const { revision } = await call('get_state', { token })
  await reject('select_first_president', { token: guests[0].token, revision, random: true })
  await reject('select_first_president', { token, revision, random: true, target: guests[0].me.id })
  const picked = await call('select_first_president', { token, revision, random: true })
  expect(picked.room!.game!.phase).toBe('nominate')
  expect(lobby.room!.players.some((p) => p.id === picked.room!.game!.president)).toBe(true)
  await reject('select_first_president', { token, revision: picked.revision, random: true })
  const stop = { token, revision: picked.revision, confirmed: true }
  await reject('reset_game', { ...stop, token: guests[0].token })
  await reject('reset_game', { ...stop, confirmed: false })
  const observer = await call('get_state', { token: guests[0].token })
  expect(observer.room!.game!.firstPresident).toEqual({ id: picked.room!.game!.president!, method: 'random' })
  expect(observer.modeNotices.join(' ')).toContain('무작위 추첨')
  const stopped = await call('reset_game', stop)
  const revealed = await call('get_state', { token: guests[0].token })
  expect(revealed.room!.game).toMatchObject({ phase: 'end', reason: 'stopped', winner: null })
  expect(Object.keys(revealed.room!.game!.roles)).toHaveLength(5)
  expect(revealed.availableTools).not.toContain('reset_game')
  const back = await call('reset_game', { token, revision: stopped.revision })
  expect(back.room).toMatchObject({
    game: null,
    players: lobby.room!.players,
    modes: lobby.room!.modes,
    id: room!.id,
  })
  await call('start_game', { token, revision: back.revision })
  await reject('reset_game', stop)
})

test('a 13-seat MCP cabinet can seal reports, audit and request an inquiry from concurrent snapshots', async () => {
  let now = 0
  store.close()
  store = new Store(':memory:', () => now)
  app = createApp(store, '/hitler', auth)
  const bots = await Promise.all(Array.from({ length: 13 }, (_, i) => start('P' + i)))
  const host = bots[0]
  const room = (await call('create_room', { token: host.token, name: '의회' })).room!
  for (const { token } of bots.slice(1)) await call('join_room', { id: room.id, token })
  const read = (bot: typeof host) => call('get_state', { token: bot.token })
  const act = (name: string, bot: typeof host, state: View, args = {}) =>
    call(name, { token: bot.token, revision: state.revision, ...args })
  const settings = Object.fromEntries(Object.keys(defaultModes).map((k) => [k, true]))
  const configured = await act('set_balance_modes', host, await read(host), settings)
  await act('start_game', host, configured)
  now = 10001
  const states = await Promise.all(bots.map(read))
  const auditor = bots[states.findIndex((s) => s.room!.game!.audit)]
  const [p, c, observer] = bots.filter((b) => b !== auditor)
  const first = await act('select_first_president', host, states[0], { target: p.me.id })
  expect(first.room!.game!.firstPresident).toEqual({ id: p.me.id, method: 'manual' })
  expect(first.modeNotices.join(' ')).not.toContain('무작위 추첨')
  const vote = await act('nominate_chancellor', p, first, { target: c.me.id })
  await Promise.all(bots.map((b) => act('vote', b, vote, { vote: b === observer ? 'nein' : 'ja' })))
  const cabinet = await read(p)
  const hand = cabinet.room!.game!.hand
  expect(cabinet.room!.game!.votes).toEqual({})
  expect(cabinet.room!.game!.tally).toEqual({ ja: 12, nein: 1 })
  const pair = await act('discard_policy', p, cabinet, { index: 2, confirmed: true })
  const sealed = await act('enact_policy', c, pair, { index: 0, confirmed: true })
  expect(sealed.room!.game!.phase).toBe('minutes')
  await act('submit_minutes', p, sealed, { liberal: 0 })
  expect((await read(c)).room!.game!.policyHistory[0].minutes).toBeUndefined()
  let current = await act('submit_minutes', c, sealed, { liberal: 1 })
  expect(current.room!.game!.policyHistory[0].minutes?.conflict).toBe(true)
  if (current.room!.game!.phase === 'power') {
    const order = await act('use_power', p, current, { target: observer.me.id, confirmed: true })
    expect((await read(observer)).room!.game!.countersign?.proposed).toBeNull()
    expect((await read(c)).availableTools).toContain('countersign_order')
    const signed = await act('countersign_order', c, order, { approve: true })
    current = await act('acknowledge', p, signed)
  }
  const before = await read(observer)
  expect((await read(auditor)).availableTools).toContain('audit_government')
  const result = await act('audit_government', auditor, current, { office: 'president' })
  expect(result.room!.game!.audit?.reports[0].discard).toBe(hand[2])
  expect((await read(observer)).room).toEqual(before.room)
  await Promise.all(bots.map((b, i) => act('submit_inquiry', b, current, { request: i < 3 })))
  const done = await read(host)
  const record = done.room!.game!.policyHistory[0]
  expect(record.inquiry?.liberal).toBe(hand.filter((s) => s === 'liberal').length)
  expect(record.inquiry?.requesters).toHaveLength(3)
  expect((await act('next_round', host, done)).room!.game!.phase).toBe('nominate')
})

test('AI tokens and human cookies cannot impersonate one another', async () => {
  const phone = store.read()
  const human = phone.newToken!
  await reject('get_state', { token: human })
  await reject('end_session', { token: human })
  await reject('set_name', { token: human, name: '공유' })
  await reject('start_session', { name: '  ' })
  const bot = await start('겨울')
  expect(bot.token).not.toEqual(bot.me.id)
  expect(store.read(bot.token).state!.me.isAI).toBe(false)
  expect(() =>
    store.submit(bot.token, { key: crypto.randomUUID(), action: { type: 'name', name: '비정상' } }),
  ).toThrow()
  await reject('get_state', { token: bot.me.id })
  const humanView = store.submit(human, {
    key: crypto.randomUUID(),
    action: { type: 'name', name: '가을', isAI: true },
  })
  expect(humanView.me.isAI).toBe(false)
  const renamed = await call('set_name', { token: bot.token, name: '눈' })
  expect(renamed.me.name).toBe('눈')
  expect(renamed.me.isAI).toBe(true)
  expect(JSON.stringify(renamed)).not.toContain(bot.token)
})

test('kick, leave, retries and termination remain scoped to the indicated player', async () => {
  const host = await start('봄')
  const guest = await start('여름')
  const created = await call('create_room', { token: host.token, name: '테스트' })
  const join = { token: guest.token, id: created.room!.id }
  const list = await call('get_state', { token: guest.token })
  expect(list.rooms[0].host.isAI).toBe(true)
  expect(JSON.stringify(list)).not.toContain(host.token)
  const pending = call('get_state', { token: host.token, after: created.revision })
  const joined = await call('join_room', join)
  expect((await pending).room!.count).toBe(2)
  await reject('start_game', { token: host.token, revision: created.revision })
  await reject('kick_player', { token: guest.token, revision: joined.revision, target: host.me.id })
  const kick = {
    token: host.token,
    revision: joined.revision,
    target: guest.me.id,
    request_id: crypto.randomUUID(),
  }
  expect((await call('kick_player', kick)).room!.count).toBe(1)
  const back = await call('join_room', join)
  expect((await call('kick_player', kick)).room!.count).toBe(2)
  expect((await call('leave_room', { token: guest.token, revision: back.revision })).room).toBeNull()
  await call('join_room', join)
  await call('end_session', { token: guest.token })
  await reject('get_state', { token: guest.token })
  await reject('join_room', join)
  expect((await call('get_state', { token: host.token })).room!.players).toEqual([host.me])
  await call('end_session', { token: host.token })
  expect(store.read().state!.rooms).toEqual([])
})

test('ending an AI midgame never leaves a blocking seat or a reusable token', async () => {
  const host = await start('주인')
  const bots = await Promise.all(['가', '나', '다', '라'].map(start))
  const created = await call('create_room', { token: host.token, name: '연습' })
  const id = created.room!.id
  for (const { token } of bots) await call('join_room', { id, token })
  const lobby = await call('get_state', { token: host.token })
  const started = await call('start_game', { token: host.token, revision: lobby.revision })
  expect(started.room!.game!.phase).toBe('countdown')
  const ended = await call<ReturnType<Store['endAI']>>('end_session', { token: bots[0].token })
  expect(ended).toEqual({ ended: true, gameCancelled: true, roomClosed: false })
  const back = await call('get_state', { token: host.token })
  expect(back.room!.game).toBeNull()
  expect(back.room!.count).toBe(4)
  await reject('get_state', { token: bots[0].token })
  const replacement = await start('가')
  const joined = await call('join_room', { token: replacement.token, id })
  await call('start_game', { token: host.token, revision: joined.revision })
  const closed = await call<ReturnType<Store['endAI']>>('end_session', { token: host.token })
  expect(closed).toEqual({ ended: true, gameCancelled: true, roomClosed: true })
  expect((await call('get_state', { token: replacement.token })).room).toBeNull()
})

test('existing human databases migrate, AI seats survive restart and receipts are erased on end', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sh-mcp-'))
  const file = join(dir, 'test.sqlite')
  try {
    const legacy = new Database(file)
    legacy.exec(`CREATE TABLE rooms (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, hostId TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, game TEXT
    ); CREATE TABLE players (
      id TEXT PRIMARY KEY, tokenHash TEXT NOT NULL UNIQUE, name TEXT NOT NULL DEFAULT '',
      roomId TEXT REFERENCES rooms(id) ON DELETE SET NULL, seat INTEGER NOT NULL DEFAULT 0
    )`)
    legacy.close()
    let db = new Store(file)
    const human = db.read()
    const ai = db.startAI('AI')
    const { room: lobby } = db.submit(
      ai.token,
      { key: crypto.randomUUID(), action: { type: 'create', name: '유지' } },
      'mcp',
    )
    const room = db.submit(
      ai.token,
      {
        key: crypto.randomUUID(),
        roomId: lobby!.id,
        version: lobby!.version,
        action: { type: 'modes', modes: { secretHitler: true, publicLiberal: true } },
      },
      'mcp',
    )
    db.close()
    db = new Store(file)
    expect(db.read(human.newToken).state!.me).toEqual(human.state!.me)
    expect(db.readAI(ai.token).room).toEqual(room.room)
    db.endAI(ai.token)
    db.close()
    const check = new Database(file, { readonly: true })
    expect(check.query('SELECT * FROM players WHERE isAI=1').all()).toEqual([])
    expect(check.query('SELECT * FROM receipts').all()).toEqual([])
    check.close()
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
