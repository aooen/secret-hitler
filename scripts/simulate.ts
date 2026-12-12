// bun scripts/simulate.ts — isolated, real HTTP clients, cookies and server restarts.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { normalizeBasePath } from '../server/config'
import type { Action, RequestBody, RoomView, Snapshot, Vote } from '../shared/types'

const root = resolve(import.meta.dir, '..')
const tmp = join(root, 'tmp')
mkdirSync(tmp, { recursive: true })
const data = mkdtempSync(join(tmp, 'simulation-'))
const listener = Bun.listen({ hostname: '127.0.0.1', port: 0, socket: { data() {} } })
const port = String(listener.port)
listener.stop(true)
const origin = 'http://127.0.0.1:' + port
const url = origin + normalizeBasePath(process.env.BASE_PATH)

let server: Bun.Subprocess | undefined
async function stop() {
  if (!server) return
  server.kill()
  await server.exited
}

async function restart() {
  await stop()
  server = Bun.spawn([process.execPath, 'server/index.ts'], {
    cwd: root,
    env: { ...process.env, DATA_DIR: data, PORT: port },
    stdout: 'inherit',
    stderr: 'inherit',
  })
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw Error('서버 실행 실패')
    const response = await fetch(url + '/health', { keepalive: false }).catch(() => null)
    if (response?.ok) return
    await Bun.sleep(50)
  }
  throw Error('서버 시작 시간 초과')
}

function request(action: Action, room?: RoomView): RequestBody {
  return {
    action,
    key: crypto.randomUUID(),
    roomId: room?.id,
    version: room?.version,
    gameId: room?.game?.id,
    step: room?.game?.step,
  }
}

class Phone {
  cookie = ''
  id = ''

  async send(body?: RequestBody): Promise<Snapshot> {
    const response = await fetch(url + (body ? '/api/action' : '/api/state'), {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', Origin: origin, Cookie: this.cookie },
      body: body && JSON.stringify(body),
    })
    this.cookie = response.headers.get('set-cookie')?.split(';')[0] ?? this.cookie
    if (!response.ok)
      throw Error(`${body?.action.type ?? 'state'} ${response.status} ${await response.text()}`)
    const state = (await response.json()) as Snapshot
    if (this.id) assert.equal(state.me.id, this.id)
    this.id = state.me.id
    return state
  }

  async room(body?: RequestBody) {
    const state = await this.send(body)
    assert(state.room)
    return state.room
  }
}

async function play() {
  const phones = Array.from({ length: 13 }, () => new Phone())
  const host = phones[0]
  const all = () => Promise.all(phones.map((p) => p.room()))
  const byId = (id: string | null) => phones.find((p) => p.id === id)!
  await Promise.all(
    phones.map(async (p, i) => {
      await p.send()
      await p.send(request({ type: 'name', name: '참가자' + (i + 1) }))
    }),
  )
  const { id } = await host.room(request({ type: 'create', name: '열세 명의 원탁' }))
  await Promise.all(phones.slice(1).map((p) => p.room(request({ type: 'join', id }))))
  const joined = await host.room()
  const order = joined.players.map((p) => p.id).reverse()
  const reorder = request({ type: 'reorder', order }, joined)
  await host.send(reorder) // simulate losing the response after commit
  await restart()
  const lobby = await host.room(reorder)
  assert.equal(lobby.version, joined.version + 1)
  for (const r of await all()) {
    assert.equal(r.host.id, host.id)
    assert.deepEqual(
      r.players.map((p) => p.id),
      order,
    )
  }

  const started = await host.send(request({ type: 'start' }, lobby))
  assert.equal(started.room?.game?.phase, 'countdown')
  assert.equal(started.room.game.role, null)
  let state = started
  for (let i = 0; i < 3 && state.room?.game?.deadline; i++) {
    await Bun.sleep(Math.max(0, state.room.game.deadline - state.now) + 50)
    state = await host.send()
  }
  assert.equal(state.room?.game?.phase, 'first')
  const initial = await all()
  // A receipt delayed past two phase transitions must return the current
  // player's view, not the shared countdown or the old lobby.
  assert.deepEqual(await host.room(reorder), initial[0])
  const roles = new Map(phones.map((p, i) => [p.id, initial[i].game!.role]))
  const team = [...roles].filter(([, role]) => role !== 'liberal').map(([id]) => id)
  assert.equal([...roles.values()].filter((role) => role === 'hitler').length, 1)
  assert.equal([...roles.values()].filter((role) => role === 'fascist').length, 4)
  assert.equal([...roles.values()].filter((role) => role === 'liberal').length, 8)
  initial.forEach((r, i) => {
    const me = phones[i].id
    const expected = roles.get(me) === 'fascist' ? team.filter((id) => id !== me) : []
    assert.deepEqual(r.game!.allies.map((a) => a.id).sort(), expected.sort())
  })
  await host.room(request({ type: 'first', target: host.id }, initial[0]))

  let elections = 0
  let vetoes = 0
  for (let step = 0; step < 120; step++) {
    const room = await host.room()
    const g = room.game!
    const president = byId(g.president)
    const chancellor = byId(g.chancellor)
    const act = (p: Phone, action: Action) => p.room(request(action, room))
    switch (g.phase) {
      case 'nominate':
        await act(president, {
          type: 'nominate',
          target: g.eligible.find((id) => roles.get(id) !== 'hitler')!,
        })
        break
      case 'vote': {
        const vote: Vote = ++elections <= 3 ? 'nein' : 'ja'
        const alive = phones.filter((p) => !g.dead.includes(p.id))
        const ballot = request({ type: 'vote', vote }, room)
        await alive[0].send(ballot)
        if (elections === 1) await restart()
        const recovered = await alive[0].room(ballot)
        assert.equal(recovered.version, room.version + 1)
        assert.equal(recovered.game!.mine, vote)
        assert.equal(recovered.game!.role, roles.get(alive[0].id))
        const other = await alive[1].room()
        assert.equal(other.game!.mine, null)
        assert.deepEqual(other.game!.votes, {})
        // Everyone submits from the same original snapshot, not sequential versions.
        await Promise.all(alive.slice(1).map((p) => act(p, { type: 'vote', vote })))
        const result = (await host.room()).game!
        assert.deepEqual(await alive[0].room(ballot), await alive[0].room())
        assert.deepEqual(result.votes, Object.fromEntries(alive.map((p) => [p.id, vote])))
        if (elections <= 3) {
          assert.equal(result.tracker, elections % 3)
          assert.equal(result.chaos, elections === 3)
        }
        break
      }
      case 'president':
      case 'chancellor': {
        const discarding = g.phase === 'president'
        const actor = discarding ? president : chancellor
        const privateRoom = await actor.room()
        const hand = privateRoom.game!.hand
        assert.equal(hand.length, discarding ? 3 : 2)
        assert.equal(g.draw + g.discard + hand.length + g.policies.liberal + g.policies.fascist, 17)
        const observer = phones.find((p) => p !== actor)!
        assert.deepEqual((await observer.room()).game!.hand, [])
        if (elections === 4 && discarding) {
          await restart()
          assert.deepEqual(await actor.room(), privateRoom)
          assert.deepEqual((await observer.room()).game!.hand, [])
        }
        if (!discarding && g.veto === 'available') {
          await act(chancellor, { type: 'veto' })
        } else {
          const index = Math.max(0, hand.indexOf(discarding ? 'liberal' : 'fascist'))
          const choice = request({ type: discarding ? 'discard' : 'enact', index, confirmed: true }, room)
          await actor.send(choice)
          const recovered = await actor.room(choice)
          assert.equal(recovered.version, room.version + 1)
          assert.deepEqual(recovered.game!.hand, [])
        }
        break
      }
      case 'veto':
        await act(president, { type: 'resolve', accept: ++vetoes === 1 })
        break
      case 'power': {
        const target = g.eligible.find((id) => id !== host.id && roles.get(id) !== 'hitler')!
        await act(president, { type: 'power', target })
        break
      }
      case 'inspect': {
        const observer = phones.find((p) => p !== president)!
        assert.equal((await observer.room()).game!.investigation, null)
        await act(president, { type: 'ack' })
        break
      }
      case 'discuss':
        await act(host, { type: 'next' })
        break
      case 'end':
        assert(g.winner)
        assert.equal(g.reason, 'policies')
        for (const r of await all()) assert.deepEqual(r.game!.roles, Object.fromEntries(roles))
        await act(host, { type: 'reset' })
        for (const r of await all()) {
          assert.equal(r.game, null)
          assert.deepEqual(
            r.players.map((p) => p.id),
            order,
          )
        }
        console.log(
          `13명, 선거 ${elections}회, 거부권 ${vetoes}회, 서버 재시작 3회, 승리 및 대기실 복귀 확인`,
        )
        return
      default:
        throw Error('예상하지 못한 단계 ' + g.phase)
    }
  }
  throw Error('게임 진행 횟수 초과')
}

try {
  await restart()
  await play()
} finally {
  await stop()
  if (dirname(resolve(data)) === tmp) rmSync(data, { recursive: true, force: true })
}
