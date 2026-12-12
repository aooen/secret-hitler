import { expect, test } from 'bun:test'
import { act, advance, newGame, viewGame } from '../server/game'
import { defaultModes } from '../shared/modes'
import type { GameAction, Modes, Vote } from '../shared/types'

// The engine shuffles roles and cards. Keep the simulated decision stream repeatable.
function decisions(seed: number) {
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 2 ** 32
  }
  function pick<T>(values: T[]) {
    if (!values.length) throw new Error('No legal action')
    return values[Math.floor(random() * values.length)]!
  }
  return { random, pick }
}

const allModes = Object.fromEntries(Object.keys(defaultModes).map((k) => [k, true])) as Modes
for (const modes of [defaultModes, allModes])
  for (let n = 5; n <= 16; n++) {
    test(`${n}-player game (${modes === defaultModes ? 'classic' : 'all modes'}) keeps all seats in sync and conserves the deck`, () => {
      const { random, pick } = decisions(n)
      const players = Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'Player ' + i }))
      const host = players[0]!.id
      const game = newGame(players, 0, modes)
      advance(game, 10000)
      const send = (id: string, action: GameAction) => act(game, players, host, id, action)
      let ballots: Record<string, Vote> = {}

      // Each policy takes at most three election attempts. Ten policies guarantee a winner.
      for (let turn = 0; turn < 30 * (n + 14); turn++) {
        const views = new Map(players.map(({ id }) => [id, viewGame(game, players, id)]))
        const state = views.get(host)!
        const { president, chancellor, phase, eligible, dead, policies } = state
        const alive = [...views.keys()].filter((id) => !dead.includes(id))
        const pile = [...game.draw, ...game.discard, ...game.hand]
        expect(pile.filter((card) => card === 'liberal').length + policies.liberal).toBe(6)
        expect(pile.filter((card) => card === 'fascist').length + policies.fascist).toBe(11)
        expect(eligible.every((id) => alive.includes(id))).toBe(true)
        expect(state.round).toBeLessThanOrEqual(30)

        for (const [id, view] of views) {
          expect(view.phase).toBe(phase)
          const hidden = modes.secretHitler && phase !== 'end' && game.roles[id] === 'hitler'
          expect(view.role).toBe(hidden ? 'fascist' : game.roles[id])
          expect(!!view.audit).toBe(game.auditor === id)
          expect(view.auditor).toBe(phase === 'end' ? game.auditor : null)
          expect(view.roles).toEqual(phase === 'end' ? game.roles : {})
          expect(view.votes).toEqual(phase === 'vote' || modes.secretBallot ? {} : ballots)
          if (modes.secretBallot) expect(view.voted).toEqual([])
          if (phase === 'vote') expect(view.mine).toBe(ballots[id] ?? null)
          const published = modes.publicLiberal && (phase === 'inspect' || phase === 'discuss')
          if (!published && (phase !== 'inspect' || id !== president)) expect(view.investigation).toBeNull()
          const legislator =
            (id === president && phase === 'president') || (id === chancellor && phase === 'chancellor')
          const peeking = id === president && phase === 'inspect' && state.power === 'peek'
          expect(view.hand).toEqual(legislator ? game.hand : peeking ? game.draw.slice(0, 3) : [])
        }

        switch (phase) {
          case 'first':
            send(host, { type: 'first', target: pick(eligible) })
            break
          case 'nominate':
          case 'power':
            expect(alive).toContain(president!)
            send(president!, { type: phase, target: pick(views.get(president!)!.eligible), confirmed: true })
            break
          case 'vote': {
            const voter = pick(alive.filter((id) => !views.get(id)!.mine))
            const vote = random() < 0.57 ? 'ja' : 'nein'
            send(voter, { type: 'vote', vote })
            ballots[voter] = vote
            break
          }
          case 'president':
            send(president!, { type: 'discard', index: pick([0, 1, 2]), confirmed: true })
            break
          case 'chancellor':
            if (state.veto === 'available' && random() < 0.5) send(chancellor!, { type: 'veto' })
            else send(chancellor!, { type: 'enact', index: pick([0, 1]), confirmed: true })
            break
          case 'veto':
            send(president!, { type: 'resolve', accept: random() < 0.5 })
            break
          case 'minutes':
            send(president!, { type: 'report', liberal: pick([0, 1, 2, 3]) })
            send(chancellor!, { type: 'report', liberal: pick([0, 1, 2]) })
            break
          case 'countersign':
            send(chancellor!, { type: 'countersign', approve: state.countersign!.refused })
            break
          case 'inspect':
            send(president!, { type: 'ack' })
            break
          case 'discuss':
            for (const id of alive) {
              if (views.get(id)!.audit?.canAudit) send(id, { type: 'audit', office: 'president' })
              if (state.inquiry) send(id, { type: 'inquiry', request: random() < 0.25 })
            }
            send(host, { type: 'next' })
            ballots = {}
            break
          case 'end':
            expect(state.winner).toBeTruthy()
            return
          default:
            throw new Error(`Unexpected phase ${phase}`)
        }
      }
      throw new Error('Game failed to terminate')
    })
  }
