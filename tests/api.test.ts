import { afterEach, beforeEach, expect, test } from 'bun:test'
import { createApp } from '../server/index'
import { Store } from '../server/store'
import type { Action, RequestBody, RoomView, Snapshot } from '../shared/types'

let app: ReturnType<typeof createApp>
let store: Store
let now: number
beforeEach(() => {
  now = 1_800_000_000_000
  store = new Store(':memory:', () => now)
  app = createApp(store)
})
afterEach(() => store.close())

function command(action: Action, room?: RoomView): RequestBody {
  return {
    key: crypto.randomUUID(),
    action,
    roomId: room?.id,
    version: room?.version,
    gameId: room?.game?.id,
    step: room?.game?.step,
  }
}

function post(cookie: string, body: unknown, headers = {}) {
  return app.request('/api/action', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', cookie, ...headers },
    body: JSON.stringify(body),
  })
}

async function phone(name: string) {
  const bootstrap = await app.request('/api/state')
  const cookie = bootstrap.headers.get('Set-Cookie')!.split(';')[0]
  const poll = (query = '') => app.request('/api/state' + query, { headers: { cookie } })
  async function send(action: Action, room?: RoomView) {
    const res = await post(cookie, command(action, room))
    expect(res.status).toBe(200)
    return res.json() as Promise<Snapshot>
  }
  const { me } = await send({ type: 'name', name })
  return {
    me,
    cookie,
    poll,
    send,
    read: async () => (await poll()).json() as Promise<Snapshot>,
    reject: async (body: unknown, status = 409) => {
      const res = await post(cookie, body)
      expect(res.status).toBe(status)
      expect(Object.keys((await res.json()) as object)).toEqual(['error'])
    },
  }
}

test('sessions require a server-issued private cookie and a same-origin request', async () => {
  const res = await app.request('https://example.org/api/state')
  const { me } = (await res.json()) as Snapshot
  expect(me.name).toBe('')
  const cookie = res.headers.get('Set-Cookie')!
  expect(cookie).toContain('HttpOnly')
  expect(cookie).toContain('Secure')
  expect(cookie).toContain('SameSite=Strict')
  expect(cookie).not.toContain(me.id)
  expect(res.headers.get('Cache-Control')).toContain('no-store')
  const body = command({ type: 'name', name: '가람' })
  expect((await post('sh_session=' + me.id, body)).status).toBe(401)
  expect((await post(cookie, body, { Origin: 'https://other.test' })).status).toBe(403)
  expect((await post(cookie, body, { 'Content-Type': 'text/plain' })).status).toBe(400)
  expect((await post(cookie, { body, pad: 'a'.repeat(8192) })).status).toBe(413)
  expect((await post(cookie, null)).status).toBe(400)
})

test('only the host can rearrange and remove other members, even across refresh and stale retries', async () => {
  const [a, b, c] = await Promise.all(['가람', '모래', '은하'].map(phone))
  await a.reject(command({ type: 'name', name: '  ' }), 400)
  const initial = (await a.send({ type: 'create', name: '별빛' })).room!
  await a.reject(command({ type: 'start' }, initial))
  const join = command({ type: 'join', id: initial.id })
  expect((await post(b.cookie, join)).status).toBe(200)
  expect((await c.read()).rooms).toEqual([
    { id: initial.id, name: '별빛', host: a.me, count: 2, playing: false },
  ])
  const room = (await c.send({ type: 'join', id: initial.id })).room!
  expect(room.players).toEqual([a.me, b.me, c.me])
  const order = [c.me.id, a.me.id, b.me.id]
  await a.reject(command({ type: 'reorder', order }, initial))
  await a.reject(command({ type: 'reorder', order: [a.me.id, a.me.id, b.me.id] }, room), 400)
  await b.reject(command({ type: 'reorder', order }, room), 403)
  await b.reject(command({ type: 'kick', target: c.me.id }, room), 403)
  const reordered = (await a.send({ type: 'reorder', order }, room)).room!
  expect((await b.read()).room!.players).toEqual([c.me, a.me, b.me])
  const kicked = (await a.send({ type: 'kick', target: b.me.id }, reordered)).room!
  const replay = await post(b.cookie, join)
  expect(((await replay.json()) as Snapshot).room).toBeNull()
  await b.reject({ ...join, action: { type: 'name', name: '바다' } })
  now += 86400_000
  expect((await c.read()).room).toEqual(kicked)
  await a.reject(command({ type: 'kick', target: a.me.id }, kicked), 400)
  await c.send({ type: 'leave' }, kicked)
  const last = (await a.read()).room!
  expect(last.players).toEqual([a.me])
  expect(last.host).toEqual(a.me)
  expect((await a.send({ type: 'leave' }, last)).rooms).toEqual([])
})

test('host departure closes the waiting room once and releases every seat, including sleeping phones', async () => {
  const [host, active, asleep] = await Promise.all(['방장', '가람', '하늘'].map(phone))
  const initial = (await host.send({ type: 'create', name: '아침' })).room!
  const join = { type: 'join', id: initial.id } as const
  await active.send(join)
  const lobby = (await asleep.send(join)).room!
  await host.reject(command({ type: 'leave' }, initial))
  expect((await host.read()).room).toEqual(lobby)

  const leave = command({ type: 'leave' }, lobby)
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = await post(host.cookie, leave)
    expect(result.status).toBe(200)
    expect(await result.json()).toEqual({ me: host.me, room: null, rooms: [], now })
  }
  expect(await active.read()).toEqual({ me: active.me, room: null, rooms: [], now })
  await active.reject(command(join))
  now += 86400_000
  const wake = await asleep.poll('?roomId=' + lobby.id + '&version=' + lobby.version)
  expect(wake.status).toBe(200)
  expect(await wake.json()).toEqual({ me: asleep.me, room: null, rooms: [], now })
  const fresh = (await host.send({ type: 'create', name: '다음 날' })).room!
  const joined = (await asleep.send({ type: 'join', id: fresh.id })).room!
  await asleep.reject(command({ type: 'leave' }, lobby))
  await host.reject(command({ type: 'leave' }, lobby))
  const retried = await post(host.cookie, leave)
  expect(((await retried.json()) as Snapshot).room).toEqual(joined)
  expect((await asleep.read()).room).toEqual(joined)
})

test('duplicate names and new arrivals over 16 seats are rejected transactionally', async () => {
  const [a, ...others] = await Promise.all(Array.from({ length: 17 }, (_, i) => phone('참가자' + i)))
  const room = (await a.send({ type: 'create', name: '저녁 모임' })).room!
  const action = { type: 'join', id: room.id } as const
  const duplicate = await phone(' 참가자0 ')
  await duplicate.reject(command(action))
  const results = await Promise.all(others.map((p) => post(p.cookie, command(action))))
  expect(results.filter((r) => r.ok)).toHaveLength(15)
  expect((await a.read()).room!.count).toEqual(16)
})

test('polling honors deadlines, and concurrent votes require the same ballot and game', async () => {
  const people = await Promise.all(['가', '나', '다', '라', '마', '바'].map(phone))
  const [a, b] = people
  const { id } = (await a.send({ type: 'create', name: '투표' })).room!
  for (const p of people.slice(1, 5)) await p.send({ type: 'join', id })
  const lobby = (await a.read()).room!
  await b.reject(command({ type: 'start' }, lobby), 403)
  const countdown = (await a.send({ type: 'start' }, lobby)).room!
  await a.reject(command({ type: 'leave' }, lobby))
  await a.reject(command({ type: 'leave' }, countdown))
  const query = '?roomId=' + id + '&version=' + countdown.version
  expect((await b.poll(query)).status).toBe(204)
  await people[5].reject(command({ type: 'join', id }))
  now += 3000
  expect(((await (await b.poll(query)).json()) as Snapshot).room!.game!.phase).toBe('reveal')
  now += 7000
  const first = (await a.read()).room!
  await a.reject(command({ type: 'kick', target: b.me.id }, first))
  await a.reject(command({ type: 'reset' }, first), 403)
  await b.reject(command({ type: 'first', target: b.me.id }, first))
  const nominate = (await a.send({ type: 'first', target: a.me.id }, first)).room!
  const vote = (await a.send({ type: 'nominate', target: b.me.id }, nominate)).room!
  const yes = command({ type: 'vote', vote: 'ja' }, vote)
  await a.reject({ ...yes, gameId: crypto.randomUUID() })
  await a.reject({ ...yes, step: 0 })
  await a.reject({ ...yes, version: nominate.version })
  expect((await post(a.cookie, yes)).status).toBe(200)
  await a.reject(command({ type: 'vote', vote: 'nein' }, vote))
  expect((await b.read()).room!.game!.votes).toEqual({})
  await Promise.all(people.slice(1, 5).map((p) => p.send({ type: 'vote', vote: 'ja' }, vote)))
  const president = (await a.read()).room!
  expect(president.game!.hand).toHaveLength(3)
  expect((await b.read()).room!.game!.hand).toEqual([])
  await a.reject(command({ type: 'discard', index: 5 }, president))
  await a.reject({ ...yes, action: { type: 'discard', index: 0, confirmed: 'false' } }, 400)
  const chancellor = (await a.send({ type: 'discard', index: 0, confirmed: true }, president)).room!
  expect(chancellor.game!.hand).toEqual([])
  expect((await b.read()).room!.game!.hand).toHaveLength(2)
  expect(((await (await post(a.cookie, yes)).json()) as Snapshot).room).toEqual(chancellor)
})
