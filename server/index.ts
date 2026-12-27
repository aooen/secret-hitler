import { locales, translator } from '../shared/i18n'
import { matchLocale, negotiateLocale } from '../shared/locale'
import { localizeError } from './errors'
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

const supported = Object.keys(locales)
function translate(header?: string) {
  return translator(negotiateLocale(header, supported, process.env.PUBLIC_DEFAULT_LOCALE))
}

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
    c.header('Vary', 'Cookie, Accept-Language')
    const detected = matchLocale(c.req.header('Accept-Language'), supported)
    if (detected) c.header('Content-Language', detected)
    const origin = c.req.header('Origin')
    const site = c.req.header('Sec-Fetch-Site')
    if (
      (site && site !== 'same-origin' && site !== 'none') ||
      (origin && (!URL.canParse(origin) || new URL(origin).host !== new URL(c.req.url).host))
    ) {
      throw new RequestError('error.crossOrigin', 403)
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
      onError: (c) => c.json({ error: translate(c.req.header('Accept-Language'))('error.size') }, 413),
    }),
    async (c) => {
      if (!/^application\/json(?:\s*;|$)/i.test(c.req.header('Content-Type') ?? '')) {
        throw new RequestError('error.json', 400)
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
    const t = translate(c.req.header('Accept-Language'))
    if (error instanceof RequestError) return c.json({ error: localizeError(error.message, t) }, error.status)
    if (error instanceof GameError) return c.json({ error: localizeError(error.message, t) }, 409)
    console.error(error)
    return c.json({ error: t('error.retry') }, 500)
  })
  return app
}

if (import.meta.main) {
  const dir = process.env.DATA_DIR || './data'
  mkdirSync(dir, { recursive: true })
  const store = new Store(join(dir, 'table.sqlite'))
  const base = normalizeBasePath(process.env.BASE_PATH)
  const app = createApp(store, base)
  store.cleanup()
  const cleanupTimer = setInterval(
    () => {
      try {
        store.cleanup()
      } catch (error) {
        console.error('Session cleanup failed', error)
      }
    },
    60 * 60 * 1000,
  ).unref()
  const server = Bun.serve({
    hostname: process.env.BIND_ADDRESS?.trim() || '127.0.0.1',
    port: Number(process.env.PORT || 3000),
    fetch: app.fetch,
  })
  let closing = false
  async function shutdown() {
    if (closing) return
    closing = true
    clearInterval(cleanupTimer)
    try {
      await server.stop()
    } finally {
      store.close()
    }
  }
  process.once('SIGINT', shutdown)
  process.once('SIGTERM', shutdown)
  console.log(`Listening on ${new URL(base + '/', server.url)}`)
}
