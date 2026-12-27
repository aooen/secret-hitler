import { expect, test } from 'bun:test'
import { locales, negotiateLocale, translator } from '../shared/i18n'
import { createApp } from '../server/index'
import { Store } from '../server/store'

test('browser languages take priority over the build default', () => {
  const supported = ['en', 'ko']
  expect(negotiateLocale('ko-KR, en;q=0.8', supported, 'en')).toBe('ko')
  expect(negotiateLocale('ko;q=0.1, en-US;q=0.9', supported, 'ko')).toBe('en')
  expect(negotiateLocale('ko;q=0, fr', supported)).toBe('en')
  expect(negotiateLocale('fr-CA, *;q=0.5', supported, 'ko')).toBe('ko')
  expect(negotiateLocale(undefined, supported, 'unknown')).toBe('en')
  expect(negotiateLocale('es-MX', [...supported, 'es', 'es-MX'])).toBe('es-MX')
})

test('the bundled translations have matching keys and placeholders', () => {
  expect(Object.keys(locales.ko).sort()).toEqual(Object.keys(locales.en).sort())
  const tokens = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort()
  for (const [key, text] of Object.entries(locales.en)) {
    expect(tokens(locales.ko[key]), key).toEqual(tokens(text))
  }
  expect(translator('en')('playerName.self', { name: '$&{name}' })).toBe('$&{name} (you)')
})

test('the API negotiates the browser language and localizes validation errors', async () => {
  const store = new Store(':memory:')
  try {
    const app = createApp(store)
    for (const [language, code] of [
      ['ko-KR, en;q=0.8', 'ko'],
      ['en-US', 'en'],
    ]) {
      const headers = { 'Accept-Language': language }
      const response = await app.request('/api/state', { headers })
      expect(response.headers.get('Content-Language')).toBe(code)
      const bad = await app.request('/api/action', { headers, method: 'POST' })
      expect(await bad.json()).toEqual({ error: translator(code)('error.json') })
    }
  } finally {
    store.close()
  }
})
