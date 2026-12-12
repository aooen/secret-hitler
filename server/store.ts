import { Database } from 'bun:sqlite'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import type { Modes, Player, RequestBody, RoomInfo, Snapshot } from '../shared/types'
import { defaultModes } from '../shared/modes'
import { act, advance, newGame, restoreGame, stopGame, viewGame, type Game } from './game'

type Member = Player & { roomId: string | null }
type PlayerRow = { id: string; name: string; isAI: number }
type RoomRow = {
  id: string
  name: string
  hostId: string
  version: number
  game: string | null
  modes: string | null
}
type Room = Omit<RoomRow, 'game' | 'modes'> & { game: Game | null; players: Player[]; modes: Modes }

export class RequestError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 401 | 403 | 409 = 409,
  ) {
    super(message)
  }
}

function check(
  valid: unknown,
  message = '잘못된 요청입니다.',
  status: RequestError['status'] = 400,
): asserts valid {
  if (!valid) throw new RequestError(message, status)
}

const sha256 = (text: string) => createHash('sha256').update(text).digest('hex')
const stale = '진행 상황이 바뀌었습니다. 다시 확인해 주세요.'
const invalidToken = 'AI 세션 토큰을 확인해 주세요.'

function player(row: PlayerRow): Player {
  return { id: row.id, name: row.name, isAI: !!row.isAI }
}

function cleanName(input: string, max: number) {
  check(typeof input === 'string')
  const name = input.normalize('NFC').trim().replace(/\s+/gu, ' ')
  check(
    /[^\p{Z}\p{C}\p{M}]/u.test(name) &&
      !/[\p{Cc}\p{Cs}\u202A-\u202E\u2066-\u2069]/u.test(name) &&
      [...name].length <= max,
    `이름은 1~${max}자로 입력해 주세요.`,
  )
  return name
}

// Validate primitives before any dispatch. In particular, a truthy string must never
// count as a confirmation, a veto decision, or a card index.
function parseRequest(input: unknown): RequestBody {
  const body = input as RequestBody
  check(typeof body?.key === 'string' && /^[a-zA-Z0-9_.:-]{8,128}$/.test(body.key))
  const action = body.action
  switch (action?.type) {
    case 'name':
    case 'create':
      check(typeof action.name === 'string')
      break
    case 'join':
      check(typeof action.id === 'string')
      break
    case 'modes':
      check(
        action.modes &&
          typeof action.modes === 'object' &&
          Object.keys(action.modes).length > 0 &&
          Object.entries(action.modes).every(
            ([k, v]) => Object.hasOwn(defaultModes, k) && typeof v === 'boolean',
          ),
      )
      break
    case 'power':
      check(
        typeof action.target === 'string' &&
          (action.confirmed === undefined || typeof action.confirmed === 'boolean'),
      )
      break
    case 'kick':
    case 'first':
    case 'nominate':
      check(typeof action.target === 'string')
      break
    case 'reorder':
      check(Array.isArray(action.order) && action.order.every((id) => typeof id === 'string'))
      break
    case 'vote':
      check(action.vote === 'ja' || action.vote === 'nein')
      break
    case 'audit':
      check(action.office === 'president' || action.office === 'chancellor')
      break
    case 'inquiry':
      check(typeof action.request === 'boolean')
      break
    case 'countersign':
      check(typeof action.approve === 'boolean')
      break
    case 'report':
      check(Number.isInteger(action.liberal))
      break
    case 'discard':
    case 'enact':
      check(
        Number.isInteger(action.index) &&
          (action.confirmed === undefined || typeof action.confirmed === 'boolean'),
      )
      break
    case 'resolve':
      check(typeof action.accept === 'boolean')
      break
    case 'veto':
    case 'ack':
    case 'next':
    case 'leave':
    case 'start':
    case 'reset':
    case 'randomFirst':
      break
    default:
      throw new RequestError('알 수 없는 요청입니다.', 400)
  }
  return body
}

export class Store {
  private readonly db: Database

  constructor(
    filename: string,
    private readonly clock: () => number = Date.now,
  ) {
    this.db = new Database(filename, { create: true, strict: true })
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = FULL;
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS rooms (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, hostId TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 1, game TEXT, modes TEXT
      );
      CREATE TABLE IF NOT EXISTS players (
        id TEXT PRIMARY KEY, tokenHash TEXT NOT NULL UNIQUE, name TEXT NOT NULL DEFAULT '',
        isAI INTEGER NOT NULL DEFAULT 0,
        roomId TEXT REFERENCES rooms(id) ON DELETE SET NULL, seat INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS room_seats ON players(roomId, seat);
      CREATE TABLE IF NOT EXISTS receipts (
        player TEXT NOT NULL REFERENCES players(id), key TEXT NOT NULL, digest TEXT NOT NULL,
        PRIMARY KEY (player, key)
      ) WITHOUT ROWID;
    `)
    // Older databases contain only browser sessions. Preserve their seats and games.
    if (!this.db.query("SELECT 1 FROM pragma_table_info('players') WHERE name='isAI'").get()) {
      this.db.exec('ALTER TABLE players ADD COLUMN isAI INTEGER NOT NULL DEFAULT 0')
    }
    if (!this.db.query("SELECT 1 FROM pragma_table_info('rooms') WHERE name='modes'").get()) {
      this.db.exec('ALTER TABLE rooms ADD COLUMN modes TEXT')
    }
  }

  close() {
    this.db.close()
  }

  private member(token?: string, channel: 'browser' | 'mcp' = 'browser'): Member | null {
    if (!token) return null
    const row = this.db
      .query<PlayerRow & { roomId: string | null }, [string, number]>(
        'SELECT id, name, roomId, isAI FROM players WHERE tokenHash = ? AND isAI = ?',
      )
      .get(sha256(token), Number(channel === 'mcp'))
    return row ? { ...player(row), roomId: row.roomId } : null
  }

  startAI(name: string) {
    const token = 'ai_' + randomBytes(32).toString('base64url')
    const me: Member = { id: randomUUID(), name: cleanName(name, 8), isAI: true, roomId: null }
    return this.db
      .transaction(() => {
        this.db
          .query('INSERT INTO players(id, tokenHash, name, isAI) VALUES (?, ?, ?, 1)')
          .run(me.id, sha256(token), me.name)
        return { token, state: this.snapshot(me, this.clock())! }
      })
      .immediate()
  }

  readAI(token: string) {
    return this.db.transaction(() => {
      const me = this.member(token, 'mcp')
      check(me, invalidToken, 401)
      return this.snapshot(me, this.clock())!
    })()
  }

  endAI(token: string) {
    // Only an explicit end_session revokes a seat. An HTTP disconnect has no effect.
    return this.db
      .transaction(() => {
        const me = this.member(token, 'mcp')
        check(me, invalidToken, 401)
        let roomClosed = false
        let gameCancelled = false
        if (me.roomId) {
          const room = this.load(me.roomId, this.clock())
          roomClosed = room.hostId === me.id
          gameCancelled = !!room.game && room.game.phase !== 'end'
          if (roomClosed) {
            this.db.query('DELETE FROM rooms WHERE id = ?').run(room.id)
          } else {
            // Keeping a half-dealt game would stall the vote or orphan its current office.
            room.game = null
            this.save(room)
          }
        }
        this.db.query('DELETE FROM receipts WHERE player = ?').run(me.id)
        this.db.query('DELETE FROM players WHERE id = ?').run(me.id)
        return { ended: true, roomClosed, gameCancelled }
      })
      .immediate()
  }

  private load(id: string, now: number): Room {
    const row = this.db.query<RoomRow, [string]>('SELECT * FROM rooms WHERE id = ?').get(id)
    check(row, '이미 닫힌 방입니다.', 409)
    const players = this.db
      .query<PlayerRow, [string]>('SELECT id, name, isAI FROM players WHERE roomId = ? ORDER BY seat')
      .all(id)
      .map(player)
    const room: Room = {
      ...row,
      players,
      game: row.game ? restoreGame(row.game) : null,
      modes: { ...defaultModes, ...(row.modes && JSON.parse(row.modes)) },
    }
    // Deadlines live in SQLite, so a sleeping table or process restart cannot stall a phase.
    if (room.game && advance(room.game, now)) this.save(room)
    return room
  }

  private save(room: Room) {
    this.db
      .query('UPDATE rooms SET version = ?, game = ?, modes = ? WHERE id = ?')
      .run(++room.version, room.game && JSON.stringify(room.game), JSON.stringify(room.modes), room.id)
  }

  private list(): RoomInfo[] {
    // The lobby query never selects a serialized game or a private player credential.
    return this.db
      .query<
        {
          id: string
          name: string
          hostId: string
          hostName: string
          hostAI: number
          count: number
          playing: number
        },
        []
      >(
        `
      SELECT r.id, r.name, r.hostId, h.name AS hostName, h.isAI AS hostAI, count(*) AS count, r.game IS NOT NULL AS playing
      FROM rooms r JOIN players h ON h.id = r.hostId JOIN players p ON p.roomId = r.id
      GROUP BY r.id ORDER BY r.rowid DESC
    `,
      )
      .all()
      .map((r) => ({
        id: r.id,
        name: r.name,
        host: { id: r.hostId, name: r.hostName, isAI: !!r.hostAI },
        count: r.count,
        playing: !!r.playing,
      }))
  }

  private snapshot(member: Member, now: number, roomId?: string, version?: number): Snapshot | null {
    const me = { id: member.id, name: member.name, isAI: !!member.isAI }
    if (!member.roomId) return { me, now, room: null, rooms: this.list() }
    const room = this.load(member.roomId, now)
    const privateReport =
      room.game?.auditor === me.id && room.game.auditReports.at(-1)?.round === room.game.round
    if (room.id === roomId && room.version === version && !privateReport) return null
    const { id, name, players, game } = room
    return {
      me,
      now,
      rooms: [],
      room: {
        id,
        name,
        players,
        count: players.length,
        version: room.version,
        modes: room.modes,
        host: players.find((p) => p.id === room.hostId)!,
        playing: !!game,
        game: game ? viewGame(game, players, me.id) : null,
      },
    }
  }

  read(token?: string, roomId?: string, version?: number) {
    return this.db.transaction(() => {
      let member = this.member(token)
      let newToken: string | undefined
      if (!member) {
        newToken = randomBytes(32).toString('hex')
        member = { id: randomUUID(), name: '', roomId: null }
        this.db.query('INSERT INTO players(id, tokenHash) VALUES (?, ?)').run(member.id, sha256(newToken))
      }
      return { newToken, state: this.snapshot(member, this.clock(), roomId, version) }
    })()
  }

  submit(token: string | undefined, input: unknown, channel: 'browser' | 'mcp' = 'browser'): Snapshot {
    const body = parseRequest(input)
    // A commit includes the receipt, seat changes, all decisions and the shuffled deck.
    // On a lost response, return the current private view without replaying a historical hand.
    return this.db
      .transaction(() => {
        const member = this.member(token, channel)
        check(member, channel === 'mcp' ? invalidToken : '세션을 다시 확인해 주세요.', 401)
        const now = this.clock()
        const digest = sha256(JSON.stringify(body))
        const receipt = this.db
          .query<{ digest: string }, [string, string]>(
            'SELECT digest FROM receipts WHERE player = ? AND key = ?',
          )
          .get(member.id, body.key)
        if (receipt) {
          check(receipt.digest === digest, '이미 사용된 요청 번호입니다.', 409)
        } else {
          this.apply(member, body, now)
          this.db
            .query('INSERT INTO receipts(player, key, digest) VALUES (?, ?, ?)')
            .run(member.id, body.key, digest)
        }
        return this.snapshot(this.member(token, channel)!, now)!
      })
      .immediate()
  }

  private apply(member: Member, body: RequestBody, now: number) {
    const a = body.action
    if (!member.roomId) {
      check(!body.roomId, stale, 409)
      if (a.type === 'name') {
        this.db.query('UPDATE players SET name = ? WHERE id = ?').run(cleanName(a.name, 8), member.id)
        return
      }
      check(member.name, '먼저 이름을 입력해 주세요.', 409)
      if (a.type === 'create') {
        const id = randomUUID()
        this.db
          .query('INSERT INTO rooms(id, name, hostId) VALUES (?, ?, ?)')
          .run(id, cleanName(a.name, 20), member.id)
        this.db.query('UPDATE players SET roomId = ?, seat = 0 WHERE id = ?').run(id, member.id)
        return
      }
      check(a.type === 'join', stale, 409)
      const room = this.load(a.id, now)
      check(!room.game, '이미 게임이 시작되었습니다.', 409)
      check(room.players.length < 16, '방이 가득 찼습니다.', 409)
      check(
        !room.players.some((p) => p.name.toLowerCase() === member.name.toLowerCase()),
        '같은 이름이 있습니다. 다른 이름을 입력해 주세요.',
        409,
      )
      this.db
        .query(
          `UPDATE players SET roomId = ?, seat = (SELECT max(seat) + 1 FROM players WHERE roomId = ?)
        WHERE id = ?`,
        )
        .run(a.id, a.id, member.id)
      this.save(room)
      return
    }

    check(body.roomId === member.roomId, stale, 409)
    const room = this.load(member.roomId, now)
    const { players, game } = room
    const isHost = member.id === room.hostId
    // Parallel submissions can cross each other, never a game or step boundary.
    const parallel =
      game?.phase === 'vote' && a.type === 'vote'
        ? Object.keys(game.votes).length
        : game?.phase === 'minutes' && a.type === 'report'
          ? Object.keys(game.sealed).length
          : game?.phase === 'discuss' && (a.type === 'inquiry' || a.type === 'audit')
            ? Object.keys(game.inquiryVotes).length
            : 0
    check(
      typeof body.version === 'number' &&
        Number.isInteger(body.version) &&
        body.version >= room.version - parallel &&
        body.version <= room.version,
      stale,
      409,
    )
    if (game) {
      check(body.gameId === game.id && body.step === game.step, stale, 409)
      switch (a.type) {
        case 'reset':
          check(
            isHost && (game.phase === 'end' || a.confirmed === true),
            '게임 중에는 방장의 종료 확인이 필요합니다.',
            403,
          )
          if (game.phase === 'end') room.game = null
          else stopGame(game)
          break
        case 'name':
        case 'create':
        case 'join':
        case 'kick':
        case 'reorder':
        case 'modes':
        case 'leave':
        case 'start':
          throw new RequestError('게임 진행 중에는 사용할 수 없습니다.')
        default:
          act(game, players, room.hostId, member.id, a)
      }
      // A private audit must not change the public revision or reveal its timing.
      if (a.type === 'audit') {
        this.db.query('UPDATE rooms SET game = ? WHERE id = ?').run(JSON.stringify(game), room.id)
        return
      }
    } else {
      check(!body.gameId && body.step == null, stale, 409)
      check(isHost || a.type === 'leave', '방장만 할 수 있습니다.', 403)
      switch (a.type) {
        case 'leave':
        case 'kick': {
          if (a.type === 'leave' && isHost) {
            // ON DELETE SET NULL releases every seat atomically, including sleeping phones.
            this.db.query('DELETE FROM rooms WHERE id = ?').run(room.id)
            return
          }
          const target = a.type === 'kick' ? a.target : member.id
          check(a.type === 'leave' || target !== member.id, '자신을 내보낼 수 없습니다.')
          const result = this.db
            .query('UPDATE players SET roomId = NULL WHERE id = ? AND roomId = ?')
            .run(target, room.id)
          check(result.changes === 1, stale, 409)
          break
        }
        case 'reorder':
          check(
            a.order.length === players.length && players.every((p) => a.order.includes(p.id)),
            '모든 참가자를 한 자리씩 배치해 주세요.',
          )
          a.order.forEach((id, seat) =>
            this.db.query('UPDATE players SET seat = ? WHERE id = ?').run(seat, id),
          )
          break
        case 'modes':
          Object.assign(room.modes, a.modes)
          break
        case 'start':
          check(players.length >= 5 && players.length <= 16, '5명부터 16명까지 시작할 수 있습니다.', 409)
          room.game = newGame(players, now, room.modes)
          break
        default:
          throw new RequestError(stale)
      }
    }
    this.save(room)
  }
}
