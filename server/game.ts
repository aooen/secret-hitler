import { randomInt } from 'node:crypto'
import { defaultModes } from '../shared/modes'
import { distribution, initialDeck, needsConfirmation, partyOf, powers } from '../shared/rules'
import type {
  AuditReport,
  GameAction,
  GameView,
  Office,
  Party,
  Phase,
  Player,
  PolicyRecord,
  Role,
} from '../shared/types'

// Only the server persists this object. viewGame is the sole projection sent
// to clients, including the host and eliminated players.
export type Game = Omit<
  GameView,
  | 'eligible'
  | 'voted'
  | 'mine'
  | 'role'
  | 'allies'
  | 'draw'
  | 'discard'
  | 'investigation'
  | 'nextPresident'
  | 'presidentOrder'
  | 'voteCount'
  | 'tally'
  | 'audit'
  | 'inquiry'
  | 'countersign'
  | 'minutesSubmitted'
> & {
  sealed: Record<string, number>
  proposed: string | null
  rejected: string | null
  inquiryVotes: Record<string, boolean>
  auditReports: AuditReport[]
  discards: Partial<Record<Office, Party>>
  draw: Party[]
  discard: Party[]
  lastGovernment: { president: string; chancellor: string } | null
  investigated: string[]
  specialAnchor: string | null
}

export class GameError extends Error {}

function check(condition: unknown, message = '지금은 할 수 없는 행동이에요.'): asserts condition {
  if (!condition) throw new GameError(message)
}

function shuffle<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[items[i], items[j]] = [items[j], items[i]]
  }
  return items
}

export function newGame(players: Player[], now: number, modes = defaultModes): Game {
  const count = distribution(players.length)
  check(count.liberal > 0, '5명부터 16명까지 시작할 수 있어요.')
  check(new Set(players.map((p) => p.id)).size === players.length)
  const roles = shuffle<Role>([
    ...Array(count.liberal).fill('liberal'),
    ...Array(count.fascist).fill('fascist'),
    'hitler',
  ])
  const liberals = players.filter((_, i) => roles[i] === 'liberal')
  return {
    auditor: modes.auditOffice ? liberals[randomInt(liberals.length)].id : null,
    auditReports: [],
    discards: {},
    inquiryVotes: {},
    proposed: null,
    rejected: null,
    sealed: {},
    id: crypto.randomUUID(),
    phase: 'countdown',
    step: 0,
    deadline: now + 3000,
    round: 1,
    modes: { ...modes },
    publicInvestigations: [],
    roles: Object.fromEntries(players.map(({ id }, i) => [id, roles[i]])),
    firstPresident: null,
    president: null,
    chancellor: null,
    dead: [],
    votes: {},
    policies: { liberal: 0, fascist: 0 },
    policyHistory: [],
    board: powers(players.length),
    draw: shuffle<Party>([
      ...Array(initialDeck.liberal).fill('liberal'),
      ...Array(initialDeck.fascist).fill('fascist'),
    ]),
    discard: [],
    hand: [],
    shuffles: 0,
    tracker: 0,
    lastGovernment: null,
    investigated: [],
    specialAnchor: null,
    veto: null,
    power: null,
    target: null,
    enacted: null,
    chaos: false,
    winner: null,
    reason: null,
  }
}

function enter(g: Game, phase: Phase) {
  g.phase = phase
  g.step++
}

export function advance(g: Game, now: number): boolean {
  if (g.deadline === null || now < g.deadline) return false
  if (g.phase === 'countdown') {
    enter(g, 'reveal')
    // Keep the timeline even if no one was polling at the boundary.
    g.deadline += 7000
  }
  if (now >= g.deadline) {
    enter(g, 'first')
    g.deadline = null
  }
  return true
}

function eligible(g: Game, players: Player[]): string[] {
  const living = players.map((p) => p.id).filter((id) => !g.dead.includes(id))
  switch (g.phase) {
    case 'first':
      return living
    case 'nominate':
      return living.filter(
        (id) =>
          id !== g.president &&
          id !== g.lastGovernment?.chancellor &&
          (living.length <= 5 || id !== g.lastGovernment?.president),
      )
    case 'power':
      return living.filter(
        (id) => id !== g.president && (g.power !== 'investigate' || !g.investigated.includes(id)),
      )
    default:
      return []
  }
}

export function stopGame(g: Game) {
  check(g.phase !== 'end')
  if (g.phase === 'vote') g.votes = {}
  g.deadline = null
  g.sealed = {}
  g.proposed = null
  g.winner = null
  g.reason = 'stopped'
  enter(g, 'end')
}

function finish(g: Game, side: Party, reason: 'policies' | 'elected' | 'executed') {
  g.winner = side
  g.reason = reason
  enter(g, 'end')
}

function replenish(g: Game, threshold: number) {
  if (g.draw.length > threshold || !g.discard.length) return
  g.draw = shuffle(g.draw.concat(g.discard))
  g.discard = []
  g.shuffles++
}

function policyRecord(g: Game, party: Party): PolicyRecord {
  return {
    party,
    slot: g.policies[party],
    round: g.round,
    chaos: g.chaos,
    president: g.chaos ? null : g.president,
    chancellor: g.chaos ? null : g.chancellor,
  }
}

export function restoreGame(json: string): Game {
  const g: Game = JSON.parse(json)
  g.modes = { ...defaultModes, ...g.modes }
  g.firstPresident ??= null
  g.publicInvestigations ??= []
  g.auditor ??= null
  g.auditReports ??= []
  g.discards ??= {}
  g.inquiryVotes ??= {}
  g.sealed ??= {}
  g.proposed ??= null
  g.rejected ??= null
  // Older saves only identify the current round. Leave earlier slots unattributed.
  g.policyHistory ??= g.enacted ? [policyRecord(g, g.enacted)] : []
  return g
}

function enact(g: Game, policy: Party) {
  g.enacted = policy
  g.tracker = 0
  const count = ++g.policies[policy]
  g.policyHistory.push(policyRecord(g, policy))
  if (count === (policy === 'liberal' ? 5 : 6)) return finish(g, policy, 'policies')

  if (!g.chaos && policy === 'fascist') g.power = g.board[count - 1]
  // Refill below three after a policy. If a peek precedes legislation,
  // do the pre-session refill now so the president sees the actual top cards.
  replenish(g, g.power === 'peek' ? 3 : 2)
  if (g.modes.sealedMinutes && !g.chaos) return enter(g, 'minutes')
  afterLegislation(g)
}

function afterLegislation(g: Game) {
  enter(g, g.power === 'peek' ? 'inspect' : g.power ? 'power' : 'discuss')
}

function failure(g: Game) {
  if (++g.tracker === 3) {
    g.chaos = true
    g.lastGovernment = null
    enact(g, g.draw.shift()!)
  } else {
    // A veto may leave fewer than three cards. If it triggered chaos,
    // that top card had to be enacted before recycling the discard pile.
    replenish(g, 2)
    enter(g, 'discuss')
  }
}

function ballot(g: Game, population: number) {
  const votes = Object.values(g.votes)
  if (votes.length < population) return
  if (votes.filter((v) => v === 'ja').length <= population / 2) return failure(g)

  const chancellor = g.chancellor!
  g.lastGovernment = { president: g.president!, chancellor }
  if (g.policies.fascist >= 3 && g.roles[chancellor] === 'hitler') {
    return finish(g, 'fascist', 'elected')
  }
  replenish(g, 3)
  g.hand = g.draw.splice(0, 3)
  enter(g, 'president')
}

function executive(g: Game, target: string) {
  g.target = target
  if (g.power === 'investigate') {
    g.investigated.push(target)
    if (g.modes.publicLiberal) {
      g.publicInvestigations.push({ round: g.round, target, party: partyOf(g.roles[target]) })
    }
    return enter(g, 'inspect')
  }
  if (g.power === 'execute') {
    g.dead.push(target)
    if (g.roles[target] === 'hitler') return finish(g, 'liberal', 'executed')
  }
  enter(g, 'discuss')
}

function upcomingPresidents(g: Game, players: Player[]): Player[] {
  if (!g.president || g.phase === 'end' || (g.power === 'special' && !g.target)) return []
  // Walk backwards through counterclockwise seats from the last regular president.
  const anchor = players.findIndex((p) => p.id === (g.specialAnchor ?? g.president))
  const order = players
    .map((_, i) => players[(anchor + players.length - 1 - i) % players.length])
    .filter((p) => !g.dead.includes(p.id))
  // A special term is extra, even if the appointee is also next in rotation.
  if (g.power === 'special') order.unshift(players.find((p) => p.id === g.target)!)
  return order
}

function nextRound(g: Game, players: Player[]) {
  const [next] = upcomingPresidents(g, players)
  g.specialAnchor = g.power === 'special' ? g.president : null
  g.president = next.id
  g.round++
  g.chancellor = null
  g.votes = {}
  g.discards = {}
  g.inquiryVotes = {}
  g.proposed = null
  g.rejected = null
  g.veto = null
  g.enacted = null
  g.chaos = false
  g.power = null
  g.target = null
  enter(g, 'nominate')
}

function pendingInquiry(g: Game, players: Player[], actorId: string): GameView['inquiry'] {
  if (!g.modes.inquiry || g.phase !== 'discuss' || !g.enacted || g.chaos || g.policyHistory.at(-1)?.inquiry)
    return null
  const remaining = 2 - g.policyHistory.filter((p) => p.inquiry && p.inquiry.liberal !== null).length
  if (!remaining) return null
  return {
    remaining,
    required: Math.ceil((players.length - g.dead.length) / 5),
    submitted: Object.keys(g.inquiryVotes).length,
    mine: g.inquiryVotes[actorId] ?? null,
  }
}

function canAudit(g: Game, id: string) {
  return (
    g.modes.auditOffice &&
    g.auditor === id &&
    g.phase === 'discuss' &&
    !g.dead.includes(id) &&
    !!g.enacted &&
    !g.chaos &&
    g.president !== id &&
    g.chancellor !== id &&
    g.auditReports.length < 2 &&
    !g.auditReports.some((r) => r.round === g.round)
  )
}

export function act(g: Game, players: Player[], hostId: string, actorId: string, action: GameAction): void {
  check(players.some((p) => p.id === actorId))
  const president = g.president === actorId
  const chancellor = g.chancellor === actorId
  switch (action.type) {
    case 'randomFirst':
      check(g.phase === 'first' && hostId === actorId)
      g.president = players[randomInt(players.length)].id
      g.firstPresident = { id: g.president, method: 'random' }
      return enter(g, 'nominate')
    case 'report': {
      check(g.phase === 'minutes' && (president || chancellor) && !Object.hasOwn(g.sealed, actorId))
      check(Number.isInteger(action.liberal) && action.liberal >= 0 && action.liberal <= (president ? 3 : 2))
      g.sealed[actorId] = action.liberal
      const p = g.sealed[g.president!],
        c = g.sealed[g.chancellor!]
      if (p === undefined || c === undefined) return
      // Compare public claims only. A plausible lie is not evidence of a contradiction.
      const conflict = p < c || p - c > 1 || (g.enacted === 'liberal' ? c === 0 : c === 2)
      g.policyHistory.at(-1)!.minutes = { president: p, chancellor: c, conflict }
      g.sealed = {}
      return afterLegislation(g)
    }
    case 'countersign': {
      check(g.phase === 'countersign' && chancellor && g.proposed && typeof action.approve === 'boolean')
      const target = g.proposed
      check(action.approve || !g.rejected, '이미 한 번 서명을 거부했습니다.')
      g.proposed = null
      if (action.approve) return executive(g, target)
      g.rejected = target
      return enter(g, 'power')
    }
    case 'inquiry': {
      const poll = pendingInquiry(g, players, actorId)
      check(poll && poll.mine === null && !g.dead.includes(actorId) && typeof action.request === 'boolean')
      g.inquiryVotes[actorId] = action.request
      if (poll.submitted + 1 === players.length - g.dead.length) {
        const requesters = players.filter((p) => g.inquiryVotes[p.id]).map((p) => p.id)
        const liberal =
          requesters.length >= poll.required
            ? [g.discards.president, g.discards.chancellor, g.enacted].filter((c) => c === 'liberal').length
            : null
        g.policyHistory.at(-1)!.inquiry = { requesters, liberal }
      }
      return
    }
    case 'audit': {
      const office = action.office
      check(canAudit(g, actorId) && (office === 'president' || office === 'chancellor'))
      const discard = g.discards[office]
      check(discard && g[office] && g.enacted)
      g.auditReports.push({ round: g.round, office, target: g[office]!, discard, enacted: g.enacted })
      return
    }
    case 'first':
    case 'nominate':
    case 'power':
      check(action.type === g.phase && (action.type === 'first' ? hostId === actorId : president))
      check(eligible(g, players).includes(action.target), '선택할 수 없는 대상이에요.')
      if (action.type === 'first') {
        g.president = action.target
        g.firstPresident = { id: g.president, method: 'manual' }
        return enter(g, 'nominate')
      }
      if (action.type === 'nominate') {
        g.chancellor = action.target
        return enter(g, 'vote')
      }
      if (action.type === 'power' && g.power === 'investigate' && g.modes.publicLiberal) {
        check(
          action.confirmed === true,
          '퍼블릭 리버럴 모드에서는 조사 결과가 모두에게 공개됩니다. 다시 확인해 주세요.',
        )
      }
      if (g.modes.countersign) {
        check(action.target !== g.rejected, '수상이 거부한 대상은 다시 지목할 수 없습니다.')
        g.proposed = action.target
        return enter(g, 'countersign')
      }
      return executive(g, action.target)
    case 'vote':
      check(g.phase === 'vote' && !g.dead.includes(actorId))
      check(action.vote === 'ja' || action.vote === 'nein')
      check(!Object.hasOwn(g.votes, actorId), '이미 투표했어요.')
      g.votes[actorId] = action.vote
      return ballot(g, players.length - g.dead.length)
    case 'discard':
    case 'enact': {
      const discard = action.type === 'discard'
      check(discard ? g.phase === 'president' && president : g.phase === 'chancellor' && chancellor)
      const { index } = action
      check(Number.isInteger(index) && index >= 0 && index < g.hand.length)
      check(
        action.confirmed === true || !needsConfirmation(g.roles[actorId], g.hand, index),
        '선택한 정책을 한 번 더 확인해 주세요.',
      )
      const [card] = g.hand.splice(index, 1)
      if (discard) {
        if (g.modes.auditOffice || g.modes.inquiry) g.discards.president = card
        g.discard.push(card)
        if (g.policies.fascist === 5) g.veto = 'available'
        return enter(g, 'chancellor')
      }
      if (g.modes.auditOffice || g.modes.inquiry) g.discards.chancellor = g.hand[0]
      g.discard.push(...g.hand)
      g.hand = []
      if (g.veto === 'available') g.veto = null
      return enact(g, card)
    }
    case 'veto':
      check(g.phase === 'chancellor' && chancellor && g.veto === 'available')
      g.veto = 'requested'
      return enter(g, 'veto')
    case 'resolve':
      check(g.phase === 'veto' && president && typeof action.accept === 'boolean')
      if (!action.accept) {
        g.veto = 'denied'
        return enter(g, 'chancellor')
      }
      g.veto = 'accepted'
      g.discards = {}
      g.discard.push(...g.hand)
      g.hand = []
      return failure(g)
    case 'ack':
      check(g.phase === 'inspect' && president)
      return enter(g, 'discuss')
    case 'next':
      check(g.phase === 'discuss' && hostId === actorId)
      check(!pendingInquiry(g, players, actorId), '국정조사 요구 여부를 모두 제출해야 합니다.')
      return nextRound(g, players)
    default:
      throw new GameError('알 수 없는 행동이에요.')
  }
}

export function viewGame(g: Game, players: Player[], actorId: string): GameView {
  check(players.some((p) => p.id === actorId))
  const hidden = g.modes.secretHitler && g.phase !== 'end'
  const visibleRole = (id: string): Role => (hidden ? partyOf(g.roles[id]) : g.roles[id])
  const role = g.phase === 'countdown' ? null : visibleRole(actorId)
  const knowsTeam = role === 'fascist' || (role === 'hitler' && players.length <= 6)
  const allies = knowsTeam
    ? players
        .filter((p) => p.id !== actorId && g.roles[p.id] !== 'liberal')
        .map((p) => ({ id: p.id, role: visibleRole(p.id) }))
    : []
  const president = g.president === actorId
  const inspect = g.phase === 'inspect' && president
  const signatory = president || actorId === g.chancellor
  const publicResult = g.modes.publicLiberal && (g.phase === 'inspect' || g.phase === 'discuss')
  const presidentOrder = upcomingPresidents(g, players)
  const ballots = Object.values(g.votes)
  const ja = ballots.filter((v) => v === 'ja').length
  const secret = g.modes.secretBallot
  const legislating =
    (g.phase === 'president' && president) || (g.phase === 'chancellor' && g.chancellor === actorId)
  return {
    id: g.id,
    phase: g.phase,
    step: g.step,
    deadline: g.deadline,
    round: g.round,
    minutesSubmitted: Object.keys(g.sealed),
    inquiry: pendingInquiry(g, players, actorId),
    auditor: g.phase === 'end' ? g.auditor : null,
    audit:
      g.auditor === actorId && role
        ? {
            remaining: 2 - g.auditReports.length,
            canAudit: canAudit(g, actorId),
            reports: g.auditReports.map((r) => ({ ...r })),
          }
        : null,
    modes: { ...g.modes },
    publicInvestigations: g.publicInvestigations.map((entry) => ({ ...entry })),
    firstPresident: g.firstPresident,
    president: g.president,
    chancellor: g.chancellor,
    dead: [...g.dead],
    nextPresident: presidentOrder[0] ?? null,
    presidentOrder,
    // Observers cannot infer the rejected name from a missing candidate.
    eligible: eligible(g, players).filter((id) => !signatory || id !== g.rejected),
    countersign:
      g.modes.countersign && g.power && g.power !== 'peek'
        ? {
            proposed: signatory ? g.proposed : null,
            rejected: signatory ? g.rejected : null,
            refused: !!g.rejected,
          }
        : null,
    voted: secret ? [] : players.map((p) => p.id).filter((id) => Object.hasOwn(g.votes, id)),
    voteCount: ballots.length,
    tally: g.phase !== 'vote' && ballots.length ? { ja, nein: ballots.length - ja } : null,
    votes: secret || g.phase === 'vote' ? {} : { ...g.votes },
    mine: secret && g.phase !== 'vote' ? null : (g.votes[actorId] ?? null),
    role,
    allies,
    policies: { ...g.policies },
    policyHistory: g.policyHistory.map((entry) => ({ ...entry })),
    board: [...g.board],
    draw: g.draw.length,
    discard: g.discard.length,
    shuffles: g.shuffles,
    tracker: g.tracker,
    hand: legislating ? [...g.hand] : inspect && g.power === 'peek' ? g.draw.slice(0, 3) : [],
    veto: g.veto,
    power: g.power,
    target: g.target,
    investigation:
      (inspect || publicResult) && g.power === 'investigate' ? partyOf(g.roles[g.target!]) : null,
    enacted: g.enacted,
    chaos: g.chaos,
    winner: g.winner,
    reason: g.reason,
    roles: g.phase === 'end' ? { ...g.roles } : {},
  }
}
