import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { Hono } from 'hono'
import { serveStatic } from '@hono/bun'
import { bodyLimit } from 'hono/body-limit'
import { getCookie, setCookie } from 'hono/cookie'
import { GameError } from './game'
import { mcpConfig, normalizeBasePath } from './config'
import { mcpHandler } from './mcp'
import { RequestError, Store } from './store'

const cookieName = 'sh_session'

export function createApp(store: Store, path?: string, mcp = mcpConfig()) {
  const base = normalizeBasePath(path)
  const api = base + '/api'
  const app = new Hono()

  app.use('*', async (c, next) => {
    c.header('X-Content-Type-Options', 'nosniff')
    c.header('Cache-Control', 'no-cache')
    c.header(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "object-src 'none'",
        "frame-ancestors 'none'",
        "base-uri 'none'",
        "img-src 'self' data:",
        "style-src 'self' 'unsafe-inline'",
      ].join('; '),
    )
    await next()
  })
  // Keep document-relative URLs inside this mount, even for a bare /hitler link.
  if (base) app.get(base, (c) => c.redirect(base + '/' + new URL(c.req.url).search, 308))
  app.get(base + '/docs', (c) => c.redirect(base + '/docs/' + new URL(c.req.url).search, 308))
  app.get(base + '/health', (c) => c.text('ok'))
  if (mcp.enabled) app.all(base + '/mcp', mcpHandler(store, mcp.apiKey))

  app.use(api + '/*', async (c, next) => {
    c.header('Cache-Control', 'private, no-store')
    c.header('Vary', 'Cookie')
    const origin = c.req.header('Origin')
    const site = c.req.header('Sec-Fetch-Site')
    if (
      (site && site !== 'same-origin' && site !== 'none') ||
      (origin && (!URL.canParse(origin) || new URL(origin).host !== new URL(c.req.url).host))
    ) {
      throw new RequestError('다른 출처의 요청입니다.', 403)
    }
    await next()
  })
  app.get(api + '/state', (c) => {
    const { newToken, state } = store.read(
      getCookie(c, cookieName),
      c.req.query('roomId'),
      Number(c.req.query('version')),
    )
    if (newToken)
      setCookie(c, cookieName, newToken, {
        path: api,
        httpOnly: true,
        sameSite: 'Strict',
        maxAge: 365 * 86400,
        secure: c.req.url.startsWith('https:') || c.req.header('X-Forwarded-Proto') === 'https',
      })
    return state ? c.json(state) : c.body(null, 204)
  })
  app.post(
    api + '/action',
    bodyLimit({
      maxSize: 8192,
      onError: (c) => c.json({ error: '요청이 너무 큽니다.' }, 413),
    }),
    async (c) => {
      if (!/^application\/json(?:\s*;|$)/i.test(c.req.header('Content-Type') ?? '')) {
        throw new RequestError('JSON 형식으로 요청해 주세요.', 400)
      }
      const body = await c.req.json<unknown>().catch(() => null)
      return c.json(store.submit(getCookie(c, cookieName), body))
    },
  )
  app.use(
    base + '/*',
    serveStatic({
      root: './dist',
      rewriteRequestPath: (filename) => filename.slice(base.length),
      onFound: (path, c) => {
        // A phone can reuse the print assets and webfont across reloads on a weak LAN.
        if (/\.(?:woff2|png|svg|webp)$/i.test(path)) c.header('Cache-Control', 'public, max-age=86400')
      },
    }),
  )

  app.onError((error, c) => {
    if (error instanceof RequestError) return c.json({ error: error.message }, error.status)
    if (error instanceof GameError) return c.json({ error: error.message }, 409)
    console.error(error)
    return c.json({ error: '잠시 후 다시 시도해 주세요.' }, 500)
  })
  return app
}

if (import.meta.main) {
  const dir = process.env.DATA_DIR || './data'
  mkdirSync(dir, { recursive: true })
  const store = new Store(join(dir, 'table.sqlite'))
  const base = normalizeBasePath(process.env.BASE_PATH)
  const app = createApp(store, base)
  const server = Bun.serve({
    hostname: '0.0.0.0',
    port: Number(process.env.PORT || 3000),
    fetch: app.fetch,
  })
  console.log(`Listening on ${new URL(base + '/', server.url)}`)
}
