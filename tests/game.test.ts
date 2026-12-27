import { expect, test } from 'bun:test'
import { act, advance, GameError, newGame, restoreGame, stopGame, viewGame } from '../server/game'
import { distribution, needsConfirmation } from '../shared/rules'
import { defaultModes } from '../shared/modes'
import type { GameAction, Party } from '../shared/types'

function seats(count: number) {
  return Array.from({ length: count }, (_, i) => {
    const id = String.fromCharCode(97 + i)
    return { id, name: id.toUpperCase() }
  })
}

test('stopping a partial ballot reveals roles without votes or a winner, even after reload', () => {
  const { g, first, send } = table()
  first()
  send('a', { type: 'nominate', target: 'b' })
  send('a', { type: 'vote', vote: 'ja' })
  stopGame(g)
  const restored = restoreGame(JSON.stringify(g))
  const view = viewGame(restored, seats(6), 'b')
  expect(view).toMatchObject({
    phase: 'end',
    reason: 'stopped',
    winner: null,
    roles: g.roles,
    tally: null,
    voteCount: 0,
  })
  expect(view.votes).toEqual({})
  const countdown = newGame(seats(6), 0)
  stopGame(countdown)
  expect(advance(countdown, 20000)).toBe(false)
  expect(countdown.phase).toBe('end')
})

function table(n = 6) {
  const players = seats(n)
  const g = newGame(players, 0)
  advance(g, 10_000)
  const { liberal } = distribution(n)
  players.forEach(({ id }, i) => {
    g.roles[id] = i < liberal ? 'liberal' : i === n - 1 ? 'hitler' : 'fascist'
  })
  const send = (id: string, action: GameAction) => act(g, players, 'a', id, action)
  const view = (id = 'a') => viewGame(g, players, id)
  const first = (target = 'a') => send('a', { type: 'first', target })
  const next = () => send('a', { type: 'next' })
  function elect(target: string, approvals = n) {
    send(g.president!, { type: 'nominate', target })
    for (const { id } of players) {
      if (!g.dead.includes(id)) send(id, { type: 'vote', vote: approvals-- > 0 ? 'ja' : 'nein' })
    }
  }
  function pass(policy: Party) {
    g.hand[0] = policy
    send(g.president!, { type: 'discard', index: 2, confirmed: true })
    send(g.chancellor!, { type: 'enact', index: 0, confirmed: true })
  }
  return { g, view, send, first, next, elect, pass }
}

test('countdown hides all roles, reveal survives serialization and catches up after sleep', () => {
  const players = seats(13)
  const g = newGame(players, 100)
  expect(advance(g, 3099)).toBe(false)
  for (const { id } of players) {
    expect(viewGame(g, players, id)).toMatchObject({ role: null, allies: [], roles: {} })
  }
  const asleep = JSON.parse(JSON.stringify(g))
  expect(advance(g, 3100)).toBe(true)
  expect(g.phase).toBe('reveal')
  expect(g.deadline).toBe(10100)
  expect(advance(g, 10099)).toBe(false)
  expect(advance(g, 10100)).toBe(true)
  expect(advance(asleep, 85_000)).toBe(true)
  expect(asleep).toEqual(g)
  expect(g.phase).toBe('first')
  expect(advance(g, 86_000)).toBe(false)
  expect(() => viewGame(g, players, 'outside')).toThrow(GameError)
})

test('seat allocations include a single Hitler, who sees teammates only with 5–6 seats', () => {
  for (const n of [4, 17]) expect(() => newGame(seats(n), 0)).toThrow(GameError)
  const allies = [1, 1, 2, 2, 3, 3, 3, 4, 4, 5, 5, 5]
  for (let n = 5; n <= 16; n++) {
    const players = seats(n)
    const g = newGame(players, 0)
    advance(g, 3000)
    const roles = Object.values(g.roles)
    expect(roles.filter((role) => role === 'hitler')).toHaveLength(1)
    expect(roles.filter((role) => role === 'fascist')).toHaveLength(allies[n - 5])
    for (const { id } of players) {
      const v = viewGame(g, players, id)
      const knows = v.role === 'fascist' || (v.role === 'hitler' && n <= 6)
      const expected = players.filter((p) => p.id !== id && g.roles[p.id] !== 'liberal')
      expect(v.allies).toEqual(knows ? expected.map((p) => ({ id: p.id, role: g.roles[p.id] })) : [])
      expect(v.roles).toEqual({})
    }
  }
})

test('only the host starts, votes stay private until the last ballot, ties fail', () => {
  const { g, view, first, send, next } = table()
  expect(() => send('b', { type: 'first', target: 'c' })).toThrow(GameError)
  first('b')
  expect(() => send('a', { type: 'nominate', target: 'c' })).toThrow(GameError)
  expect(() => send('b', { type: 'nominate', target: 'b' })).toThrow(GameError)
  send('b', { type: 'nominate', target: 'c' })
  const step = g.step
  for (const id of 'abcde') send(id, { type: 'vote', vote: id <= 'c' ? 'ja' : 'nein' })
  expect(view('d')).toMatchObject({ step, votes: {}, mine: 'nein' })
  expect(view('f')).toMatchObject({ step, votes: {}, mine: null })
  expect(() => send('d', { type: 'vote', vote: 'ja' })).toThrow(GameError)
  send('f', { type: 'vote', vote: 'nein' })
  expect(view('f')).toMatchObject({ tracker: 1, phase: 'discuss', votes: { a: 'ja', d: 'nein' } })
  expect(() => send('b', { type: 'next' })).toThrow(GameError)
  next()
  expect(g.president).toBe('a')
  expect(view().eligible).toEqual(['b', 'c', 'd', 'e', 'f'])
  expect(view().votes).toEqual({})
})

test('only elected officials are term-limited, with an exception at five living voters', () => {
  const { g, view, first, elect, pass, next } = table()
  first()
  elect('b')
  pass('liberal')
  next()
  expect(view().eligible).toEqual(['c', 'd', 'e'])
  elect('d', 0)
  next()
  expect(view().eligible).toEqual(['c', 'd', 'f'])
  g.dead.push('c')
  expect(view().eligible).toEqual(['a', 'd', 'f'])
})

test('only the active official sees cards and risky choices need express confirmation', () => {
  const { g, view, send, first, elect } = table()
  first()
  elect('b')
  g.hand = ['liberal', 'fascist', 'fascist']
  expect(view('b').hand).toEqual([])
  expect(view().hand).toEqual(g.hand)
  expect(() => send('b', { type: 'discard', index: 2 })).toThrow(GameError)
  for (const index of [-1, 0.1, 3, 0]) {
    expect(() => send('a', { type: 'discard', index })).toThrow(GameError)
  }
  expect(g.hand).toHaveLength(3)
  send('a', { type: 'discard', index: 0, confirmed: true })
  expect(view().hand).toEqual([])
  expect(view('b').hand).toEqual(['fascist', 'fascist'])
  expect(() => send('b', { type: 'veto' })).toThrow(GameError)
  expect(() => send('b', { type: 'enact', index: 1 })).toThrow(GameError)
  send('b', { type: 'enact', index: 1, confirmed: true })
  expect(view()).toMatchObject({ discard: 2, enacted: 'fascist', tracker: 0 })
  for (const role of ['fascist', 'hitler'] as const) {
    expect(needsConfirmation(role, ['liberal', 'fascist', 'liberal'], 1)).toBe(true)
    expect(needsConfirmation(role, ['fascist', 'fascist', 'liberal'], 1)).toBe(false)
    expect(needsConfirmation(role, ['fascist', 'liberal'], 1)).toBe(true)
  }
})

test('history survives a reload and preserves track positions for games started before history was saved', () => {
  const { g, first, elect, pass, next, view } = table()
  first()
  elect('b')
  pass('liberal')
  next()
  elect('c')
  pass('liberal')
  expect(restoreGame(JSON.stringify(g))).toEqual(g)
  const legacy = () => restoreGame(JSON.stringify({ ...g, policyHistory: undefined }))
  expect(legacy().policyHistory).toEqual([
    { party: 'liberal', slot: 2, round: 2, chaos: false, president: 'f', chancellor: 'c' },
  ])
  next()
  Object.assign(g, legacy())
  expect(view().policyHistory).toEqual([])
  elect('a')
  pass('liberal')
  expect(view().policyHistory).toEqual([
    { party: 'liberal', slot: 3, round: 3, chaos: false, president: 'e', chancellor: 'a' },
  ])
})

test('a third failure enacts the top policy without power and clears term limits', () => {
  const { g, view, first, elect, pass, next } = table(9)
  first()
  elect('b')
  pass('liberal')
  g.draw[0] = 'fascist'
  for (const tracker of [1, 2, 0]) {
    next()
    elect('c', 0)
    expect(g.tracker).toBe(tracker)
  }
  expect(g).toMatchObject({ phase: 'discuss', chaos: true, enacted: 'fascist', power: null })
  next()
  expect(view('c').policyHistory).toEqual([
    { party: 'liberal', slot: 1, round: 1, chaos: false, president: 'a', chancellor: 'b' },
    { party: 'fascist', slot: 1, round: 4, chaos: true, president: null, chancellor: null },
  ])
  expect(view().eligible).toContain('a')
  expect(view().eligible).toContain('b')
})

test('secret mode hides Hitler among peers even from self, but keeps both Hitler victory rules', () => {
  for (const n of [5, 6, 7, 13, 16])
    for (const elected of [true, false]) {
      const { g, view, first, elect, pass, send } = table(n)
      g.modes.secretHitler = true
      const hitler = seats(n).at(-1)!.id
      for (const [id, role] of Object.entries(g.roles)) {
        const v = view(id)
        expect(v.role).toBe(role === 'liberal' ? 'liberal' : 'fascist')
        expect(v.allies).toEqual(
          role === 'liberal'
            ? []
            : Object.keys(g.roles)
                .filter((peer) => peer !== id && g.roles[peer] !== 'liberal')
                .map((id) => ({ id, role: 'fascist' })),
        )
        expect(v.roles).toEqual({})
      }
      first()
      g.policies.fascist = 3
      if (elected) elect(hitler)
      else {
        elect('b')
        pass('fascist')
        send('a', { type: 'power', target: hitler })
      }
      expect(g.winner).toBe(elected ? 'fascist' : 'liberal')
      expect(view(hitler).role).toBe('hitler')
      expect(view().roles[hitler]).toBe('hitler')
    }
})

test('public investigation requires consent and persists for all without revealing Hitler', () => {
  for (const secretHitler of [true, false])
    for (const target of ['a', 'm']) {
      const { g, first, elect, pass, send, view, next } = table(13)
      g.modes = { ...g.modes, secretHitler, publicLiberal: true }
      first('j')
      elect('b')
      pass('fascist')
      expect(() => send('j', { type: 'power', target })).toThrow('error.publicInvestigation')
      expect(view().publicInvestigations).toEqual([])
      send('j', { type: 'power', target, confirmed: true })
      const party = target === 'a' ? 'liberal' : 'fascist'
      for (const id of Object.keys(g.roles)) expect(view(id).investigation).toBe(party)
      send('j', { type: 'ack' })
      expect(view().investigation).toBe(party)
      next()
      expect(view().investigation).toBeNull()
      expect(view().publicInvestigations).toEqual([{ round: 1, target, party }])
      expect(restoreGame(JSON.stringify(g)).publicInvestigations).toEqual(view().publicInvestigations)
    }
})

test('minutes seal either statement until both arrive and compare only claims and enacted policy', () => {
  for (const policy of ['liberal', 'fascist'] as const)
    for (let p = 0; p <= 3; p++)
      for (let c = 0; c <= 2; c++) {
        const { g, view, first, elect, pass, send } = table(13)
        g.modes.sealedMinutes = true
        first()
        elect('b')
        pass(policy)
        expect(g.phase).toBe('minutes')
        expect(() => send('b', { type: 'report', liberal: 3 })).toThrow()
        expect(() => send('c', { type: 'report', liberal: 1 })).toThrow()
        expect(() => send('a', { type: 'power', target: 'c' })).toThrow()
        const firstId = policy === 'liberal' ? 'a' : 'b'
        send(firstId, { type: 'report', liberal: firstId === 'a' ? p : c })
        expect(() => send(firstId, { type: 'report', liberal: 1 })).toThrow()
        Object.assign(g, restoreGame(JSON.stringify(g)))
        for (const id of ['a', 'b', 'c']) {
          expect(view(id).policyHistory[0].minutes).toBeUndefined()
          expect(view(id)).not.toHaveProperty('sealed')
          expect(view(id).minutesSubmitted).toEqual([firstId])
        }
        send(firstId === 'a' ? 'b' : 'a', { type: 'report', liberal: firstId === 'a' ? c : p })
        expect(g.phase).toBe(policy === 'liberal' ? 'discuss' : 'power')
        const possible = [c, c + 1].includes(p) && (policy === 'liberal' ? c >= 1 : c <= 1)
        expect(view('c').policyHistory[0].minutes).toEqual({
          president: p,
          chancellor: c,
          conflict: !possible,
        })
      }
})

test('orders need the chancellor signature, and a refused target stays private and cannot be retried', () => {
  for (const count of [0, 2, 3]) {
    const { g, view, first, elect, pass, send, next } = table(9)
    g.modes.countersign = true
    g.modes.publicLiberal = true
    first()
    g.policies.fascist = count
    elect('b')
    pass('fascist')
    const candidates = view('e').eligible
    const order = { type: 'power', target: 'c', confirmed: true } as const
    send('a', order)
    expect(view('e')).toMatchObject({
      phase: 'countersign',
      target: null,
      dead: [],
      publicInvestigations: [],
      countersign: { proposed: null, rejected: null, refused: false },
    })
    expect(view('b').countersign?.proposed).toBe('c')
    if (count === 2) expect(view('e').nextPresident).toBeNull()
    expect(() => send('a', { type: 'countersign', approve: true })).toThrow()
    send('b', { type: 'countersign', approve: false })
    expect(view('e').eligible).toEqual(candidates)
    expect(view('e').countersign).toEqual({ proposed: null, rejected: null, refused: true })
    expect(view('a').eligible).not.toContain('c')
    expect(() => send('a', order)).toThrow()
    send('a', { ...order, target: 'd' })
    expect(() => send('b', { type: 'countersign', approve: false })).toThrow()
    send('b', { type: 'countersign', approve: true })
    expect(g.target).toBe('d')
    if (count === 0) {
      expect(view('e').investigation).toBe('liberal')
      send('a', { type: 'ack' })
    }
    if (count === 3) expect(g.dead).toEqual(['d'])
    next()
    if (count === 2) expect(g.president).toBe('d')
    expect(view('a').countersign).toBeNull()
  }
})

test('inquiries seal responses, require one fifth of survivors and expose only the original count twice', () => {
  const { g, first, elect, pass, next, send, view } = table(13)
  g.modes.inquiry = true
  first()
  const submit = (id: string, request: boolean) => send(id, { type: 'inquiry', request })
  for (const [index, candidate] of ['b', 'c', 'd', 'e'].entries()) {
    elect(candidate)
    g.hand = ['liberal', 'fascist', 'liberal']
    pass('liberal')
    if (index === 3) {
      expect(view().inquiry).toBeNull()
      expect(() => submit('a', true)).toThrow()
      break
    }
    expect(view().inquiry).toMatchObject({ required: 3, submitted: 0, mine: null })
    submit('b', true)
    expect(view().inquiry?.mine).toBeNull()
    expect(view().policyHistory.at(-1)?.inquiry).toBeUndefined()
    expect(() => submit('b', false)).toThrow()
    expect(() => next()).toThrow()
    for (const id of 'acdefghijklm') submit(id, id === 'a' || (index > 0 && id === 'c'))
    expect(view().inquiry).toBeNull()
    expect(view().policyHistory.at(-1)?.inquiry).toEqual(
      index === 0 ? { requesters: ['a', 'b'], liberal: null } : { requesters: ['a', 'b', 'c'], liberal: 2 },
    )
    next()
  }
})

test('the inquiry threshold excludes eliminated seats and skips automatic policies', () => {
  const { g, first, elect, pass, next, send, view } = table()
  g.modes.inquiry = true
  first()
  g.dead = ['e']
  for (let i = 0; i < 3; i++) {
    elect('b', 0)
    expect(view().inquiry).toBeNull()
    next()
  }
  elect('b')
  pass('liberal')
  expect(view().inquiry?.required).toBe(1)
  expect(() => send('e', { type: 'inquiry', request: true })).toThrow()
})

test('audit is a private extra office for one liberal, never a new party', () => {
  const players = seats(13)
  const g = newGame(players, 0, { ...defaultModes, auditOffice: true })
  expect(g.roles[g.auditor!]).toBe('liberal')
  expect(viewGame(g, players, g.auditor!).audit).toBeNull()
  advance(g, 3000)
  for (const { id } of players) {
    const v = viewGame(g, players, id)
    expect(!!v.audit).toBe(id === g.auditor)
    expect(v.auditor).toBeNull()
    expect(v).not.toHaveProperty('discards')
  }
})

test('only the living independent auditor can read two actual discards from different governments', () => {
  const { g, first, elect, pass, send, view, next } = table()
  g.modes.auditOffice = true
  g.auditor = 'd'
  first()
  elect('b')
  g.hand = ['liberal', 'fascist', 'liberal']
  pass('liberal')
  const audit = { type: 'audit', office: 'president' } as const
  const observer = view('c')
  expect(() => send('c', audit)).toThrow()
  send('d', audit)
  expect(view('c')).toEqual(observer)
  expect(view('d').audit?.reports[0]).toMatchObject({ discard: 'liberal', target: 'a' })
  expect(() => send('d', audit)).toThrow()
  next()
  elect('c')
  g.hand = ['liberal', 'fascist', 'liberal']
  pass('liberal')
  send('d', { type: 'audit', office: 'chancellor' })
  expect(view('d').audit?.reports[1]).toMatchObject({ discard: 'fascist', target: 'c' })
  expect(view('d').audit?.remaining).toBe(0)
  expect(restoreGame(JSON.stringify(g)).auditReports).toEqual(g.auditReports)
  next()
  elect('a')
  pass('liberal')
  expect(() => send('d', audit)).toThrow()
  g.auditReports = []
  g.auditor = 'a'
  expect(() => send('a', audit)).toThrow()
  g.auditor = 'd'
  g.dead.push('d')
  expect(() => send('d', audit)).toThrow()
})

test('secret ballots expose totals only after voting and never publish ballots at victory', () => {
  const { g, first, elect, send, view, next } = table()
  g.modes.secretBallot = true
  first()
  send('a', { type: 'nominate', target: 'b' })
  send('b', { type: 'vote', vote: 'ja' })
  expect(view('b').mine).toBe('ja')
  expect(view()).toMatchObject({ mine: null, voteCount: 1, voted: [], votes: {}, tally: null })
  for (const id of 'acdef') send(id, { type: 'vote', vote: 'nein' })
  expect(view('b')).toMatchObject({ mine: null, voted: [], votes: {}, tally: { ja: 1, nein: 5 } })
  next()
  expect(view().tally).toBeNull()
  g.policies.fascist = 3
  g.roles.b = 'hitler'
  elect('b', 4)
  expect(view()).toMatchObject({ phase: 'end', mine: null, voted: [], votes: {}, tally: { ja: 4, nein: 2 } })
})

test('investigation shows only party to president and forbids repeat targets', () => {
  const { view, first, elect, pass, next, send } = table(9)
  first('b')
  elect('a')
  pass('fascist')
  expect(view().power).toBe('investigate')
  expect(() => send('b', { type: 'power', target: 'b' })).toThrow(GameError)
  send('b', { type: 'power', target: 'i' })
  expect(view('b').investigation).toBe('fascist')
  expect(view().publicInvestigations).toEqual([])
  expect(view().investigation).toBeNull()
  expect(() => send('a', { type: 'ack' })).toThrow(GameError)
  send('b', { type: 'ack' })
  expect(view('b').investigation).toBeNull()
  next()
  elect('c')
  pass('fascist')
  expect(view().eligible).not.toContain('i')
  expect(view().eligible).toContain('b')
  expect(() => send('a', { type: 'power', target: 'i' })).toThrow(GameError)
})

test('peek after refill shows the next actual hand and never consumes cards', () => {
  const { g, view, first, elect, pass, send, next } = table()
  first()
  g.policies.fascist = 2
  g.discard = g.draw.splice(6)
  elect('b')
  pass('fascist')
  const top = view().hand
  expect(top).toHaveLength(3)
  expect(view()).toMatchObject({ phase: 'inspect', power: 'peek', shuffles: 1, discard: 0 })
  expect(view('b').hand).toEqual([])
  send('a', { type: 'ack' })
  next()
  elect('c')
  expect(view('f').hand).toEqual(top)
})

test('13-player investigation sees the actual clockwise successor', () => {
  const { g, view, first, elect, pass, send, next } = table(13)
  expect(view().nextPresident).toBeNull()
  first('d')
  elect('b')
  pass('fascist')
  const state = view('d')
  expect(state.power).toBe('investigate')
  expect(state.presidentOrder.map((p) => p.id).join('')).toBe('cbamlkjihgfed')
  expect(state.nextPresident).toEqual({ id: 'c', name: 'C' })
  send('d', { type: 'power', target: state.nextPresident!.id })
  send('d', { type: 'ack' })
  next()
  expect(g.president).toBe('c')
})

test('special election returns to the regular rotation even for consecutive turns', () => {
  for (const target of ['d', 'g']) {
    const { g, first, elect, pass, next, send, view } = table(7)
    first()
    g.policies.fascist = 2
    elect('b')
    pass('fascist')
    expect(g.power).toBe('special')
    expect(view().nextPresident).toBeNull()
    send('a', { type: 'power', target })
    expect(
      view()
        .presidentOrder.slice(0, 2)
        .map((p) => p.id),
    ).toEqual([target, 'g'])
    next()
    expect(g.president).toBe(target)
    expect(view().nextPresident?.id).toBe('g')
    elect('c', 0)
    next()
    expect(g.president).toBe('g')
  }
})

test('eliminated host can advance discussion but cannot vote or hold office', () => {
  const { g, first, elect, pass, next, send, view } = table()
  first('b')
  g.policies.fascist = 3
  elect('c')
  pass('fascist')
  send('b', { type: 'power', target: 'a' })
  expect(view().nextPresident?.id).toBe('f')
  expect(view().presidentOrder.map((p) => p.id)).not.toContain('a')
  expect(view().roles).toEqual({})
  next()
  expect(g.president).toBe('f')
  expect(view().eligible).not.toContain('a')
  send('f', { type: 'nominate', target: 'd' })
  expect(() => send('a', { type: 'vote', vote: 'ja' })).toThrow(GameError)
  for (const id of 'bcdef') send(id, { type: 'vote', vote: 'ja' })
  expect(g.phase).toBe('president')
})

test('veto requires both officials, cannot repeat, and counts toward chaos', () => {
  const { g, first, elect, view, send } = table()
  first()
  g.policies.fascist = 5
  g.discard = g.draw.splice(4)
  g.draw[3] = 'liberal'
  elect('b')
  send('a', { type: 'discard', index: 0, confirmed: true })
  expect(view('b').veto).toBe('available')
  send('b', { type: 'veto' })
  expect(view('c').veto).toBe('requested')
  expect(view().hand).toEqual([])
  expect(() => send('b', { type: 'resolve', accept: true })).toThrow(GameError)
  const pending = structuredClone(g)
  send('a', { type: 'resolve', accept: false })
  expect(view('b').hand).toHaveLength(2)
  expect(() => send('b', { type: 'veto' })).toThrow(GameError)
  send('b', { type: 'enact', index: 1, confirmed: true })
  expect(view().policyHistory[0]).toMatchObject({ president: 'a', chancellor: 'b', chaos: false })
  Object.assign(g, structuredClone(pending))
  send('a', { type: 'resolve', accept: true })
  expect(g).toMatchObject({ veto: 'accepted', tracker: 1, enacted: null, shuffles: 1 })
  expect(view().policyHistory).toEqual([])
  Object.assign(g, pending, { tracker: 2 })
  send('a', { type: 'resolve', accept: true })
  expect(g).toMatchObject({ veto: 'accepted', tracker: 0, chaos: true, enacted: 'liberal' })
  expect(view().policyHistory).toEqual([
    { party: 'liberal', slot: 1, round: 1, chaos: true, president: null, chancellor: null },
  ])
})

test('all four victory routes end play and reveal the roster', () => {
  for (const way of ['liberal', 'fascist', 'elected', 'executed'] as const) {
    const { g, view, first, elect, pass, send, next } = table()
    first()
    g.policies = { liberal: 4, fascist: way === 'fascist' ? 5 : 3 }
    elect(way === 'elected' ? 'f' : 'b')
    if (way === 'elected') {
      expect(g.draw).toHaveLength(17)
    } else if (way === 'executed') {
      pass('fascist')
      send('a', { type: 'power', target: 'f' })
    } else {
      pass(way)
    }
    expect(g.phase).toBe('end')
    expect(g.winner).toBe(way === 'liberal' || way === 'executed' ? 'liberal' : 'fascist')
    expect(g.reason).toBe(way === 'executed' || way === 'elected' ? way : 'policies')
    expect(view('b').roles).toEqual(g.roles)
    expect(next).toThrow(GameError)
  }
})
