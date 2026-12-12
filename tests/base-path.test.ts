import { expect, test } from 'bun:test'
import { normalizeBasePath } from '../server/config'
import { createApp } from '../server/index'
import { Store } from '../server/store'
import type { Snapshot } from '../shared/types'

test('root and nested deployments scope API, sessions and health to the same path', async () => {
  for (const prefix of ['', '/hitler', '/games/party']) {
    const db = new Store(':memory:')
    try {
      const app = createApp(db, prefix + '/')
      const origin = 'https://example.com'
      if (prefix) {
        const bare = await app.request(prefix + '?invite=1')
        expect(bare.status).toBe(308)
        expect(bare.headers.get('Location')).toBe(prefix + '/?invite=1')
        for (const path of ['/api/state', '/health', prefix + 'x/api/state']) {
          expect((await app.request(path)).status).toBe(404)
        }
      }
      expect((await app.request(prefix + '/health')).status).toBe(200)
      const api = origin + prefix + '/api'
      const bootstrap = await app.request(api + '/state')
      const cookie = bootstrap.headers.get('Set-Cookie')!
      expect(cookie).toContain('Path=' + prefix + '/api;')
      expect(cookie).toContain('Secure')
      const result = await app.request(api + '/action', {
        method: 'POST',
        headers: { cookie: cookie.split(';')[0], origin, 'content-type': 'application/json' },
        body: JSON.stringify({ key: crypto.randomUUID(), action: { type: 'name', name: '여름' } }),
      })
      expect(result.status).toBe(200)
      expect(((await result.json()) as Snapshot).me.name).toBe('여름')
    } finally {
      db.close()
    }
  }
})

test('BASE_PATH accepts literal paths and rejects invalid route patterns', () => {
  expect(normalizeBasePath()).toBe('')
  expect(normalizeBasePath('/')).toBe('')
  expect(normalizeBasePath('/hitler')).toBe('/hitler')
  expect(normalizeBasePath('/games/hitler/')).toBe('/games/hitler')
  for (const value of ['https://example.com', '//test', '/game/..', '/a//b', '/g?x', '/:path', '/a/*']) {
    expect(() => normalizeBasePath(value)).toThrow('BASE_PATH')
  }
})
