import { expect, test } from 'bun:test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { createApp } from '../server/index'
import { Store } from '../server/store'
import { partyOf } from '../shared/rules'
import type { Action, RoomView, Snapshot } from '../shared/types'

type AIState = Snapshot & { revision: string; availableTools: string[]; confirmIndexes: number[] }

test('one MCP client plays separate seats alongside a cookie-authenticated human through reset', async () => {
  let now = 1_800_000_000_000
  const db = new Store(':memory:', () => now)
  const apiKey = 'test-key'
  const app = createApp(db, '/hitler', { enabled: true, apiKey })
  const server = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch: app.fetch })
  const base = server.url.origin + '/hitler'
  const client = new Client({ name: 'mixed-table-test', version: '1.0' })
  const tokens = new Map<string, string>()

  async function call(name: string, args: Record<string, unknown>) {
    const result = await client.callTool({ name, arguments: args })
    expect(result.isError, name).not.toBe(true)
    expect(result.structuredContent).toBeDefined()
    if (name !== 'start_session') expect(result.structuredContent).not.toHaveProperty('token')
    return result.structuredContent as AIState
  }
  const readAI = (id: string) => call('get_state', { token: tokens.get(id) })
  async function actAI(view: AIState, name: string, args = {}) {
    expect(view.availableTools).toContain(name)
    return call(name, { token: tokens.get(view.me.id), revision: view.revision, ...args })
  }

  try {
    await client.connect(
      new StreamableHTTPClientTransport(new URL(base + '/mcp'), {
        requestInit: { headers: { Authorization: 'Bearer ' + apiKey } },
      }),
    )
    const bots = await Promise.all(
      Array.from({ length: 8 }, async (_, i) => {
        const ai = (await call('start_session', { name: '로봇' + i })) as AIState & { token: string }
        expect(ai.me.isAI).toBe(true)
        expect(ai.token).toBeString()
        tokens.set(ai.me.id, ai.token)
        return ai
      }),
    )
    expect(new Set(tokens.values()).size).toBe(bots.length)
    const host = bots[0].me.id
    const room = (await call('create_room', { token: tokens.get(host), name: '혼합 테스트' })).room!
    await Promise.all(bots.slice(1).map((bot) => call('join_room', { token: bot.token, id: room.id })))

    const bootstrap = await fetch(base + '/api/state')
    const cookie = bootstrap.headers.get('set-cookie')!.split(';')[0]
    async function phone(action?: Action, room?: RoomView): Promise<Snapshot> {
      const response = await fetch(base + (action ? '/api/action' : '/api/state'), {
        method: action ? 'POST' : 'GET',
        headers: { cookie, 'Content-Type': 'application/json', Origin: server.url.origin },
        body:
          action &&
          JSON.stringify({
            action,
            key: crypto.randomUUID(),
            roomId: room?.id,
            version: room?.version,
            gameId: room?.game?.id,
            step: room?.game?.step,
          }),
      })
      expect(response.status).toBe(200)
      return response.json() as Promise<Snapshot>
    }
    await phone({ type: 'name', name: '사람' })
    const person = await phone({ type: 'join', id: room.id })
    expect(person.me.isAI).toBeFalsy()
    expect(person.room!.players.filter((p) => p.isAI)).toHaveLength(8)
    const human = person.me.id
    const read = (id: string) => (id === human ? phone() : readAI(id))
    const order = [...bots.map((bot) => bot.me.id), human]
    const lobby = await actAI(await readAI(host), 'reorder_seats', { order })
    const started = await actAI(lobby, 'start_game')
    expect(started.room!.game!.role).toBeNull()
    now += 3000
    const dealt = await Promise.all(order.map(read))
    const roles = Object.fromEntries(dealt.map((s) => [s.me.id, s.room!.game!.role!]))
    for (const { me, room } of dealt) {
      const game = room!.game!
      expect(game.phase).toBe('reveal')
      expect(game.role).not.toBeNull()
      expect(game.roles).toEqual({})
      const known =
        game.role === 'fascist' ? order.filter((id) => id !== me.id && roles[id] !== 'liberal') : []
      expect(game.allies.map((p) => p.id)).toEqual(known)
    }
    now += 7000
    const first = await actAI(await readAI(host), 'select_first_president', { target: host })
    expect(first.room!.game!.nextPresident).toEqual(person.me)
    expect(first.room!.game!.presidentOrder.map((p) => p.id)).toEqual([...order].reverse())

    // Always pass a fascist policy if possible. At most two all-liberal hands
    // can precede a guaranteed opposite-party confirmation by a liberal AI.
    let confirmed = false
    for (let round = 0; round < 10; round++) {
      const current = (await phone()).room!
      const g = current.game!
      expect(g.phase).toBe('nominate')
      const president = g.president!
      const chancellor =
        g.eligible.find((id) => id !== human && roles[id] === 'liberal') ??
        g.eligible.find((id) => id !== human && roles[id] !== 'hitler')!
      if (president === human) await phone({ type: 'nominate', target: chancellor }, current)
      else await actAI(await readAI(president), 'nominate_chancellor', { target: chancellor })
      await phone({ type: 'vote', vote: 'nein' }, (await phone()).room!)
      const living = order.filter((id) => id !== human && !g.dead.includes(id))
      const voters = await Promise.all(living.map(readAI))
      for (const voter of voters) {
        expect(voter.room!.game!.votes).toEqual({})
        expect(voter.room!.game!.mine).toBeNull()
      }
      await Promise.all(voters.map((voter) => actAI(voter, 'vote', { vote: 'ja' })))
      const cabinet = await read(president)
      const cards = cabinet.room!.game!.hand
      expect(cards).toHaveLength(3)
      expect(cabinet.room!.game!.votes[human]).toBe('nein')
      expect((await readAI(chancellor)).room!.game!.hand).toEqual([])
      const index = Math.max(0, cards.indexOf('liberal'))
      if (president === human) await phone({ type: 'discard', index, confirmed: true }, cabinet.room!)
      else await actAI(cabinet as AIState, 'discard_policy', { index, confirmed: true })

      let choice = await readAI(chancellor)
      if (choice.room!.game!.veto === 'available') {
        const request = await actAI(choice, 'request_veto')
        expect(request.room!.game!.phase).toBe('veto')
        if (president === human) await phone({ type: 'resolve', accept: false }, request.room!)
        else await actAI(await readAI(president), 'resolve_veto', { accept: false })
        choice = await readAI(chancellor)
        expect(choice.availableTools).not.toContain('request_veto')
      }
      const hand = choice.room!.game!.hand
      expect(hand).toHaveLength(2)
      expect((await read(president)).room!.game!.hand).toEqual([])
      const enact = Math.max(0, hand.indexOf('fascist'))
      if (!confirmed && hand[enact] === 'fascist' && roles[chancellor] === 'liberal') {
        expect(choice.confirmIndexes).toContain(enact)
        const refusal = await client.callTool({
          name: 'enact_policy',
          arguments: {
            token: tokens.get(chancellor),
            revision: choice.revision,
            index: enact,
          },
        })
        expect(refusal.isError).toBe(true)
        expect((await readAI(chancellor)).room!.game!.hand).toEqual(hand)
        confirmed = true
      }
      const result = await actAI(choice, 'enact_policy', { index: enact, confirmed: true })
      const enacted = result.room!.game!
      expect(enacted.policyHistory).toHaveLength(round + 1)
      expect(enacted.policyHistory.at(-1)).toEqual({
        party: hand[enact],
        slot: g.policies[hand[enact]] + 1,
        round: g.round,
        president,
        chancellor,
        chaos: false,
      })
      expect((await phone()).room!.game!.policyHistory).toEqual(enacted.policyHistory)
      if (enacted.phase === 'end') break
      if (enacted.phase === 'power') {
        const target =
          enacted.eligible.find((id) => enacted.power === 'investigate' && roles[id] === 'hitler') ??
          enacted.eligible.find((id) => id !== host && id !== human && roles[id] !== 'hitler')!
        const power =
          president === human
            ? await phone({ type: 'power', target }, result.room!)
            : await actAI(await readAI(president), 'use_power', { target })
        if (power.room!.game!.phase === 'inspect') {
          expect(power.room!.game!.investigation).toBe(partyOf(roles[target]))
          expect((await readAI(living.find((id) => id !== president)!)).room!.game!.investigation).toBeNull()
          if (president === human) await phone({ type: 'ack' }, power.room!)
          else await actAI(power as AIState, 'acknowledge')
        }
      }
      await actAI(await readAI(host), 'next_round')
    }
    expect(confirmed).toBe(true)
    const finished = await readAI(host)
    expect(finished.room!.game!.reason).toBe('policies')
    expect(finished.room!.game!.roles).toEqual(roles)
    expect((await phone()).room!.game!.roles).toEqual(roles)
    const reset = await actAI(finished, 'reset_game')
    expect(reset.room!.game).toBeNull()
    for (const id of [...order.slice(1, -1), host]) await call('end_session', { token: tokens.get(id) })
    expect((await phone()).room).toBeNull()
    expect((await phone()).rooms).toEqual([])
  } finally {
    await client.close()
    server.stop(true)
    db.close()
  }
}, 30_000)
