import type { Modes } from './modes'
export type { Modes }
export type Party = 'liberal' | 'fascist'
export type Role = Party | 'hitler'
export type Vote = 'ja' | 'nein'
export type Office = 'president' | 'chancellor'
export type AuditReport = { round: number; office: Office; target: string; discard: Party; enacted: Party }
export type Power = 'investigate' | 'special' | 'peek' | 'execute'
export type Phase =
  | 'countdown'
  | 'reveal'
  | 'first'
  | 'nominate'
  | 'vote'
  | 'president'
  | 'chancellor'
  | 'veto'
  | 'minutes'
  | 'power'
  | 'countersign'
  | 'inspect'
  | 'discuss'
  | 'end'
export type Player = { id: string; name: string; isAI?: boolean }
export type RoomInfo = { id: string; name: string; host: Player; count: number; playing: boolean }
export type RoomView = RoomInfo & { players: Player[]; version: number; modes: Modes; game: GameView | null }
export type Snapshot = { me: Player; room: RoomView | null; rooms: RoomInfo[]; now: number }

export type PolicyRecord = {
  minutes?: { president: number; chancellor: number; conflict: boolean } // claimed liberal counts, never actual hands
  inquiry?: { requesters: string[]; liberal: number | null } // null when threshold was missed
  party: Party
  slot: number // 1-based position on this party's track
  round: number
  chaos: boolean
  president: string | null // no government for an automatic policy
  chancellor: string | null
}

export interface GameView {
  minutesSubmitted: string[]
  countersign: { proposed: string | null; rejected: string | null; refused: boolean } | null
  inquiry: { remaining: number; required: number; submitted: number; mine: boolean | null } | null
  auditor: string | null // identity revealed only at game end
  audit: { remaining: number; canAudit: boolean; reports: AuditReport[] } | null
  modes: Modes
  publicInvestigations: { round: number; target: string; party: Party }[]
  id: string
  phase: Phase
  step: number // changes with the phase, but not with individual votes
  deadline: number | null // server time, only countdown & reveal
  round: number
  president: string | null
  firstPresident: { id: string; method: 'random' | 'manual' } | null
  nextPresident: Player | null
  presidentOrder: Player[] // from next turn, including any appointed special president
  chancellor: string | null
  dead: string[]
  eligible: string[] // valid targets for first, nominate or power
  voted: string[]
  voteCount: number
  tally: { ja: number; nein: number } | null
  votes: Record<string, Vote> // empty until all have voted
  mine: Vote | null
  role: Role | null // null during countdown
  allies: { id: string; role: Role }[]
  policies: Record<Party, number>
  policyHistory: PolicyRecord[]
  board: (Power | null)[] // 6 fascist policy powers
  draw: number
  discard: number
  shuffles: number
  tracker: number
  hand: Party[] // private, includes peek cards during inspect
  veto: 'available' | 'requested' | 'denied' | 'accepted' | null
  power: Power | null
  target: string | null
  investigation: Party | null
  enacted: Party | null // this round
  chaos: boolean
  winner: Party | null
  reason: 'policies' | 'elected' | 'executed' | 'stopped' | null
  roles: Record<string, Role> // empty until game end
}

export type GameAction =
  | { type: 'randomFirst' }
  | { type: 'report'; liberal: number }
  | { type: 'countersign'; approve: boolean }
  | { type: 'inquiry'; request: boolean }
  | { type: 'audit'; office: Office }
  | { type: 'first' | 'nominate'; target: string }
  | { type: 'power'; target: string; confirmed?: boolean }
  | { type: 'vote'; vote: Vote }
  | { type: 'discard' | 'enact'; index: number; confirmed?: boolean }
  | { type: 'veto' | 'ack' | 'next' }
  | { type: 'resolve'; accept: boolean }
export type Action =
  | GameAction
  | { type: 'name' | 'create'; name: string }
  | { type: 'join'; id: string }
  | { type: 'kick'; target: string }
  | { type: 'reorder'; order: string[] }
  | { type: 'modes'; modes: Partial<Modes> }
  | { type: 'leave' | 'start' }
  | { type: 'reset'; confirmed?: boolean }

export type RequestBody = {
  key: string
  roomId?: string
  version?: number
  gameId?: string
  step?: number
  action: Action
}
