import { createHash, randomUUID, timingSafeEqual } from 'node:crypto'
import type { Handler } from 'hono'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import { z } from 'zod'
import { needsConfirmation } from '../shared/rules'
import { modes } from '../shared/modes'
import { locales, negotiateLocale, translator } from '../shared/i18n'
import { localizeError } from './errors'
import type { Action, RequestBody, Snapshot } from '../shared/types'
import { GameError } from './game'
import { RequestError, type Store } from './store'

type Translate = ReturnType<typeof translator>

function modeDescription(t: Translate, key: string) {
  return t('mode.' + key + '.title') + ' · ' + t('mode.' + key + '.description')
}

// These hints use only this player's projection. Store.apply and game.act are
// still the sole authority for all browser and AI actions.
function available({ me, room }: Snapshot): string[] {
  if (!room) return ['set_name', 'create_room', 'join_room']
  const host = room.host.id === me.id
  const g = room.game
  if (!g) {
    const tools = ['leave_room']
    if (host) tools.push('set_balance_modes')
    if (host && room.count > 1) tools.push('reorder_seats', 'kick_player')
    if (host && room.count >= 5) tools.push('start_game')
    return tools
  }
  const president = g.president === me.id
  switch (g.phase) {
    case 'first':
      return host ? ['select_first_president'] : []
    case 'nominate':
      return president ? ['nominate_chancellor'] : []
    case 'vote':
      return !g.dead.includes(me.id) && !g.mine ? ['vote'] : []
    case 'president':
      return president ? ['discard_policy'] : []
    case 'chancellor':
      if (g.chancellor !== me.id) return []
      return g.veto === 'available' ? ['enact_policy', 'request_veto'] : ['enact_policy']
    case 'veto':
      return president ? ['resolve_veto'] : []
    case 'minutes':
      return (president || g.chancellor === me.id) && !g.minutesSubmitted.includes(me.id)
        ? ['submit_minutes']
        : []
    case 'power':
      return president ? ['use_power'] : []
    case 'countersign':
      return g.chancellor === me.id ? ['countersign_order'] : []
    case 'inspect':
      return president ? ['acknowledge'] : []
    case 'discuss': {
      const tools = g.audit?.canAudit ? ['audit_government'] : []
      if (g.inquiry?.mine === null && !g.dead.includes(me.id)) tools.push('submit_inquiry')
      if (host && !g.inquiry) tools.push('next_round')
      return tools
    }
    case 'end':
      return host ? ['reset_game'] : []
    default:
      return []
  }
}

// Preserve the exact room, game and turn the AI saw, including on delayed
// requests. Other players' votes may legitimately advance the room version.
function cursor({ room }: Snapshot) {
  if (!room) return null
  const key = room.id + ':' + room.version
  return room.game ? key + ':' + room.game.id + ':' + room.game.step : key
}

function selection(t: Translate, value?: string): Partial<RequestBody> {
  if (value === undefined) return {}
  const parts = value.split(':')
  if (
    (parts.length !== 2 && parts.length !== 4) ||
    !parts[0] ||
    !/^\d+$/.test(parts[1]) ||
    (parts.length === 4 && (!parts[2] || !/^\d+$/.test(parts[3])))
  ) {
    throw new RequestError(t('mcp.invalidRevision'), 400)
  }
  return {
    roomId: parts[0],
    version: Number(parts[1]),
    ...(parts.length === 4 && { gameId: parts[2], step: Number(parts[3]) }),
  }
}

function describe(t: Translate, state: Snapshot) {
  const g = state.room?.game
  const modeNotices = modes.filter((m) => state.room?.modes[m.key]).map((m) => modeDescription(t, m.key))
  if (g?.firstPresident?.method === 'random') {
    const first = state.room!.players.find((p) => p.id === g.firstPresident!.id)
    modeNotices.push(t('mcp.randomPresident', { name: first?.name ?? '' }))
  }
  if (g?.reason === 'stopped') modeNotices.push(t('mcp.stopped'))
  if (g?.audit) modeNotices.push(t('mcp.auditor'))
  if (g?.modes.secretHitler && g.role === 'fascist' && g.phase !== 'end')
    modeNotices.push(t('mode.secretNotice'))
  if (
    g?.modes.publicLiberal &&
    g.phase === 'power' &&
    g.power === 'investigate' &&
    g.president === state.me.id
  ) {
    modeNotices.push(t('mcp.publicInvestigation'))
  }
  const confirmIndexes =
    g?.role && (g.phase === 'president' || g.phase === 'chancellor')
      ? g.hand.flatMap((_, i) => (needsConfirmation(g.role!, g.hand, i) ? [i] : []))
      : []
  return {
    ...state,
    revision: cursor(state),
    confirmIndexes,
    modeNotices,
    availableTools: [
      'get_state',
      ...available(state),
      ...(g && g.phase !== 'end' && state.room?.host.id === state.me.id ? ['reset_game'] : []),
      'end_session',
    ],
  }
}

async function result(t: Translate, run: () => object | Promise<object>): Promise<CallToolResult> {
  try {
    const data = await run()
    return { content: [{ type: 'text', text: JSON.stringify(data) }], structuredContent: { ...data } }
  } catch (err) {
    // Never serialize a database error, request headers or an input token.
    const text =
      err instanceof RequestError || err instanceof GameError
        ? localizeError(err.message, t)
        : t('mcp.requestFailed')
    return { isError: true, content: [{ type: 'text', text }] }
  }
}

function createServer(store: Store, t: Translate) {
  const token = z.string().min(1).max(128).describe(t('mcp.input.token'))
  const revision = z.string().max(128).describe(t('mcp.input.revision'))
  const request_id = z
    .string()
    .regex(/^[a-zA-Z0-9_.:-]{8,128}$/)
    .optional()
    .describe(t('mcp.input.requestId'))
  const target = z.string().uuid().describe(t('mcp.input.target'))
  const outside = { token, request_id }
  const seated = { ...outside, revision }
  const policy = {
    ...seated,
    index: z.number().int().min(0).max(2).describe(t('mcp.input.index')),
    confirmed: z.boolean().optional().describe(t('mcp.input.confirmed')),
  }
  const server = new McpServer(
    { name: 'secret-hitler', version: '1.0.0' },
    {
      instructions: t('mcp.instructions'),
    },
  )
  function play(args: { token: string; revision?: string; request_id?: string }, action: Action) {
    return result(t, () =>
      describe(
        t,
        store.submit(
          args.token,
          {
            key: args.request_id ?? randomUUID(),
            ...selection(t, args.revision),
            action,
          },
          'mcp',
        ),
      ),
    )
  }

  server.registerTool(
    'start_session',
    {
      description: t('mcp.start_session'),
      inputSchema: { name: z.string().describe(t('mcp.input.playerName')) },
    },
    ({ name }) =>
      result(t, () => {
        const { token, state } = store.startAI(name)
        return { token, ...describe(t, state) }
      }),
  )
  server.registerTool(
    'get_state',
    {
      description: t('mcp.get_state'),
      inputSchema: { token, after: revision.optional().describe(t('mcp.input.after')) },
      annotations: { readOnlyHint: true },
    },
    ({ token, after }, extra) =>
      result(t, async () => {
        let state = store.readAI(token)
        const until = Date.now() + 5000
        while (after && after === cursor(state) && Date.now() < until && !extra.signal.aborted) {
          await Bun.sleep(250)
          state = store.readAI(token)
        }
        return describe(t, state)
      }),
  )
  server.registerTool(
    'set_name',
    {
      description: t('mcp.set_name'),
      inputSchema: { ...outside, name: z.string() },
    },
    (args) => play(args, { type: 'name', name: args.name }),
  )
  server.registerTool(
    'create_room',
    {
      description: t('mcp.create_room'),
      inputSchema: { ...outside, name: z.string() },
    },
    (args) => play(args, { type: 'create', name: args.name }),
  )
  server.registerTool(
    'join_room',
    {
      description: t('mcp.join_room'),
      inputSchema: { ...outside, id: z.string().uuid().describe(t('mcp.input.roomId')) },
    },
    (args) => play(args, { type: 'join', id: args.id }),
  )
  server.registerTool(
    'leave_room',
    {
      description: t('mcp.leave_room'),
      inputSchema: seated,
    },
    (args) => play(args, { type: 'leave' }),
  )
  server.registerTool(
    'set_balance_modes',
    {
      description: t('mcp.set_balance_modes'),
      inputSchema: {
        ...seated,
        ...Object.fromEntries(
          modes.map((m) => [m.key, z.boolean().optional().describe(modeDescription(t, m.key))]),
        ),
      },
    },
    (args) => {
      const { token, revision, request_id, ...settings } = args
      return play({ token, revision, request_id }, { type: 'modes', modes: settings })
    },
  )
  server.registerTool(
    'reorder_seats',
    {
      description: t('mcp.reorder_seats'),
      inputSchema: {
        ...seated,
        order: z.array(z.string().uuid()).min(1).max(16).describe(t('mcp.input.order')),
      },
    },
    (args) => play(args, { type: 'reorder', order: args.order }),
  )
  server.registerTool(
    'kick_player',
    {
      description: t('mcp.kick_player'),
      inputSchema: { ...seated, target },
    },
    (args) => play(args, { type: 'kick', target: args.target }),
  )
  server.registerTool(
    'start_game',
    {
      description: t('mcp.start_game'),
      inputSchema: seated,
    },
    (args) => play(args, { type: 'start' }),
  )
  server.registerTool(
    'select_first_president',
    {
      description: t('mcp.select_first_president'),
      inputSchema: { ...seated, target: target.optional(), random: z.boolean().optional() },
    },
    (args) => {
      if (!!args.target === !!args.random)
        return result(t, () => {
          throw new GameError(t('mcp.invalidFirstPresident'))
        })
      return play(args, args.target ? { type: 'first', target: args.target } : { type: 'randomFirst' })
    },
  )
  server.registerTool(
    'nominate_chancellor',
    {
      description: t('mcp.nominate_chancellor'),
      inputSchema: { ...seated, target },
    },
    (args) => play(args, { type: 'nominate', target: args.target }),
  )
  server.registerTool(
    'vote',
    {
      description: t('mcp.vote'),
      inputSchema: { ...seated, vote: z.enum(['ja', 'nein']) },
    },
    (args) => play(args, { type: 'vote', vote: args.vote }),
  )
  server.registerTool(
    'discard_policy',
    {
      description: t('mcp.discard_policy'),
      inputSchema: policy,
    },
    (args) => play(args, { type: 'discard', index: args.index, confirmed: args.confirmed }),
  )
  server.registerTool(
    'enact_policy',
    {
      description: t('mcp.enact_policy'),
      inputSchema: policy,
    },
    (args) => play(args, { type: 'enact', index: args.index, confirmed: args.confirmed }),
  )
  server.registerTool(
    'request_veto',
    {
      description: t('mcp.request_veto'),
      inputSchema: seated,
    },
    (args) => play(args, { type: 'veto' }),
  )
  server.registerTool(
    'resolve_veto',
    {
      description: t('mcp.resolve_veto'),
      inputSchema: { ...seated, accept: z.boolean().describe(t('mcp.input.accept')) },
    },
    (args) => play(args, { type: 'resolve', accept: args.accept }),
  )
  server.registerTool(
    'use_power',
    {
      description: t('mcp.use_power'),
      inputSchema: {
        ...seated,
        target,
        confirmed: z.boolean().optional().describe(t('mcp.input.publicConsent')),
      },
    },
    (args) => play(args, { type: 'power', target: args.target, confirmed: args.confirmed }),
  )
  server.registerTool(
    'submit_minutes',
    {
      description: t('mcp.submit_minutes'),
      inputSchema: { ...seated, liberal: z.number().int().min(0).max(3).describe(t('mcp.input.liberal')) },
    },
    (args) => play(args, { type: 'report', liberal: args.liberal }),
  )
  server.registerTool(
    'countersign_order',
    {
      description: t('mcp.countersign_order'),
      inputSchema: { ...seated, approve: z.boolean().describe(t('mcp.input.approve')) },
    },
    (args) => play(args, { type: 'countersign', approve: args.approve }),
  )
  server.registerTool(
    'acknowledge',
    {
      description: t('mcp.acknowledge'),
      inputSchema: seated,
    },
    (args) => play(args, { type: 'ack' }),
  )
  server.registerTool(
    'submit_inquiry',
    {
      description: t('mcp.submit_inquiry'),
      inputSchema: { ...seated, request: z.boolean().describe(t('mcp.input.request')) },
    },
    (args) => play(args, { type: 'inquiry', request: args.request }),
  )
  server.registerTool(
    'audit_government',
    {
      description: t('mcp.audit_government'),
      inputSchema: { ...seated, office: z.enum(['president', 'chancellor']) },
    },
    (args) => play(args, { type: 'audit', office: args.office }),
  )
  server.registerTool(
    'next_round',
    {
      description: t('mcp.next_round'),
      inputSchema: seated,
    },
    (args) => play(args, { type: 'next' }),
  )
  server.registerTool(
    'reset_game',
    {
      description: t('mcp.reset_game'),
      inputSchema: { ...seated, confirmed: z.boolean().optional() },
    },
    (args) => play(args, { type: 'reset', confirmed: args.confirmed }),
  )
  server.registerTool(
    'end_session',
    {
      description: t('mcp.end_session'),
      inputSchema: { token },
      annotations: { destructiveHint: true, readOnlyHint: false },
    },
    ({ token }) => result(t, () => store.endAI(token)),
  )
  return server
}

const digest = (value: string) => createHash('sha256').update(value).digest()

export function mcpHandler(store: Store, key?: string): Handler {
  if (!key || !/^[!-~]+$/.test(key)) {
    throw new Error('Set MCP_API_KEY to a nonempty string without spaces when MCP_ENABLED=true.')
  }
  const expected = digest(key)
  return async (c) => {
    c.header('Cache-Control', 'private, no-store')
    const locale = negotiateLocale(
      c.req.header('Accept-Language'),
      Object.keys(locales),
      process.env.PUBLIC_DEFAULT_LOCALE,
    )
    const t = translator(locale)
    c.header('Vary', 'Authorization, Accept-Language')
    c.header('Content-Language', locale)
    const bearer = /^Bearer ([^\s]+)$/i.exec(c.req.header('Authorization') ?? '')
    if (!bearer || !timingSafeEqual(digest(bearer[1]), expected)) {
      c.header('WWW-Authenticate', 'Bearer realm="secret-hitler-mcp"')
      return c.json({ error: t('mcp.unauthorized') }, 401)
    }
    const origin = c.req.header('Origin')
    if (origin && (!URL.canParse(origin) || new URL(origin).host !== new URL(c.req.url).host)) {
      return c.json({ error: t('mcp.forbiddenOrigin') }, 403)
    }
    if (c.req.method !== 'POST') {
      c.header('Allow', 'POST')
      return c.body(null, 405)
    }
    // HTTP transport instances have no ownership of a player. Only the
    // per-tool token identifies an AI, even for concurrent calls on one client.
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
      maxRequestBodySize: 32 * 1024,
    })
    const server = createServer(store, t)
    try {
      await server.connect(transport)
      // A raw SDK Response bypasses Hono's prepared response headers.
      const response = await transport.handleRequest(c.req.raw)
      response.headers.set('Cache-Control', 'private, no-store')
      response.headers.set('Vary', 'Authorization, Accept-Language')
      response.headers.set('Content-Language', locale)
      response.headers.set('X-Content-Type-Options', 'nosniff')
      return response
    } finally {
      await server.close()
    }
  }
}
