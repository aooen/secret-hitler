// Run against an isolated Hono instance. No test endpoints or secrets in the app.
import { strict as assert } from 'node:assert'
import { chromium, type Locator, type APIRequestContext } from 'playwright-core'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { createApp } from '../server/index'
import { normalizeBasePath } from '../server/config'
import { Store } from '../server/store'
import type { Action, Snapshot } from '../shared/types'

let offset = 0
const store = new Store(':memory:', () => Date.now() + offset)
const path = normalizeBasePath(process.env.BASE_PATH)
const apiKey = crypto.randomUUID()
const app = createApp(store, path, { enabled: true, apiKey })
const server = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch: app.fetch })
const url = server.url.origin + path
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
const mcp = new Client({ name: 'mobile-test', version: '1.0' })

try {
  await mcp.connect(
    new StreamableHTTPClientTransport(new URL(url + '/mcp'), {
      requestInit: { headers: { Authorization: 'Bearer ' + apiKey } },
    }),
  )
  async function tool(name: string, args: Record<string, unknown>) {
    const reply = await mcp.callTool({ name, arguments: args })
    assert(!reply.isError, name)
    assert(reply.structuredContent)
    return reply.structuredContent as Record<string, unknown>
  }
  const context = await browser.newContext({
    locale: 'ko-KR',
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    // Exercise the HTTP LAN path, where no service worker is available.
    serviceWorkers: 'block',
  })
  const page = await context.newPage()
  // Constrain the test browser to the local server and its bundled assets.
  const escaped: string[] = []
  await page.route('**/*', (route) => {
    const request = new URL(route.request().url())
    if (request.origin !== server.url.origin) return route.abort()
    if (request.pathname !== path && !request.pathname.startsWith(path + '/')) escaped.push(request.pathname)
    return route.continue()
  })
  page.setDefaultTimeout(7500)
  const errors: Error[] = []
  page.on('pageerror', (error) => errors.push(error))
  const touch = await context.newCDPSession(page)
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const tap = (name: string) => button(name).tap()
  const seats = page.locator('.seat')

  async function center(loc: Locator) {
    const r = (await loc.boundingBox())!
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
  }
  async function drag(loc: Locator, destination?: Locator) {
    const start = await center(loc)
    const end = destination ? await center(destination) : { x: start.x, y: start.y - 100 }
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] })
    if (destination) await page.waitForTimeout(470)
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [end] })
    await page.waitForTimeout(90)
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  async function fit(width: number, height: number) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(350)
    assert.equal(
      await page.evaluate(() => {
        const targets = document.querySelectorAll('.seat,.cards button,.ballots button,.header-info,.turn')
        return [...targets].every((el) => {
          const r = el.getBoundingClientRect()
          return r.top >= 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight
        })
      }),
      true,
      `Controls leave ${width}×${height} viewport`,
    )
  }
  const get = async (api: APIRequestContext): Promise<Snapshot> => (await api.get(url + '/api/state')).json()
  async function send(api: APIRequestContext, action: Action) {
    const { room } = await get(api)
    const res = await api.post(url + '/api/action', {
      data: {
        action,
        key: crypto.randomUUID(),
        roomId: room?.id,
        version: room?.version,
        gameId: room?.game?.id,
        step: room?.game?.step,
      },
    })
    assert(res.ok(), await res.text())
  }

  // Hold the first poll to prove that typing doesn't depend on an API round trip.
  let release!: () => void
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  const stateUrl = url + '/api/state'
  await page.route(stateUrl, async (route) => {
    await held
    await route.fallback()
  })
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await page.locator('#name').fill('입력 중')
  assert.equal(await page.locator('.cover').count(), 0)
  assert(await page.locator('button[type=submit]').isDisabled())
  release()
  await page.unroute(stateUrl)
  await page.waitForFunction(
    () => !document.querySelector<HTMLButtonElement>('button[type=submit]')?.disabled,
  )
  assert.equal(await page.locator('#name').inputValue(), '입력 중')
  assert.equal(page.url(), url + '/')
  const language = page.locator('.language select')
  assert.equal(await language.inputValue(), 'ko')
  await language.selectOption('en')
  await button('Enter lobby').waitFor()
  assert.equal(await page.locator('h1 img').getAttribute('src'), './art/en/logo.png')
  await page.reload()
  await button('Enter lobby').waitFor()
  assert.equal(await language.inputValue(), 'en')
  await language.selectOption('ko')
  assert.equal(await page.locator('h1 img').getAttribute('src'), './art/logo.png')
  await page.locator('#name').fill('처음')
  await tap('로비 입장')
  await button('플레이어 이름 변경').waitFor()
  await page.reload()
  await tap('플레이어 이름 변경')
  assert.equal(await page.locator('#name').inputValue(), '처음')
  assert.equal(await page.locator('dialog').count(), 0)
  await page.locator('#name').fill('방장')
  await page.waitForResponse((r) => r.url().includes('/api/state'))
  assert.equal(await page.locator('#name').inputValue(), '방장')
  await tap('로비 입장')
  await button('방 만들기').waitFor()
  await page.reload()
  await button('플레이어 이름 변경').filter({ hasText: '방장' }).waitFor()
  await tap('방 만들기')
  await fit(320, 568)
  const counter = page.locator('.field span')
  for (const length of [0, 20]) {
    await page.getByPlaceholder('방 이름을 입력하세요').fill('가'.repeat(length))
    assert.equal(await counter.textContent(), length + '/20')
    assert(await counter.evaluate((el) => el.clientHeight <= parseFloat(getComputedStyle(el).lineHeight)))
  }
  await page.getByPlaceholder('방 이름을 입력하세요').fill('닫을 방')
  await tap('만들기')
  await seats.first().waitFor()
  await page.getByText('실험적 밸런스 패치', { exact: true }).tap()
  const switches = page.getByRole('switch')
  await switches.first().tap()
  await page.locator('[role=switch][aria-checked=true]').waitFor()
  await switches.nth(1).tap()
  await page.locator('[role=switch][aria-checked=true]').nth(1).waitFor()
  await tap('퍼블릭 리버럴 모드 설명')
  await page.getByText(/대상과 소속 정당이 모두에게/).waitFor()
  await page.getByRole('switch', { name: '봉인된 의사록 모드' }).tap()
  await page.locator('[role=switch][aria-checked=true]').nth(2).waitFor()
  await tap('봉인된 의사록 모드 설명')
  await page.getByText(/거짓 진술도 가능합니다/).waitFor()
  await tap('닫기')
  await page.reload({ waitUntil: 'domcontentloaded' })
  await seats.first().waitFor()
  const settings = (await get(context.request)).room!.modes
  assert(settings.secretHitler && settings.publicLiberal && settings.sealedMinutes && !settings.secretBallot)
  const guest = await browser.newPage({ locale: 'ko-KR', serviceWorkers: 'block' })
  await guest.route('**/*', (route) =>
    new URL(route.request().url()).origin === server.url.origin ? route.continue() : route.abort(),
  )
  await guest.goto(url, { waitUntil: 'domcontentloaded' })
  await guest.locator('#name').fill('손님')
  await guest.getByRole('button', { name: '로비 입장' }).click()
  await guest.getByText('닫을 방').click()
  await seats.nth(1).waitFor()
  await guest
    .getByText(/실험적 밸런스 패치/)
    .first()
    .click()
  assert.equal(await guest.locator('[role=switch]:disabled').count(), Object.keys(settings).length)
  await tap('방 나가기')
  await tap('방 닫기')
  await guest.getByText('방장이 방을 닫았습니다.').waitFor()
  await guest.getByText('아직 방이 없어요').waitFor()
  await guest.close()
  await tap('방 만들기')
  await page.getByPlaceholder('방 이름을 입력하세요').fill('모바일 테스트 테이블')
  await tap('만들기')
  await seats.first().waitFor()
  const roomId = (await get(context.request)).room!.id
  const bots = await Promise.all(
    ['가람', '긴이름테스트로봇'].map(async (name) => {
      const { token } = await tool('start_session', { name })
      assert(typeof token === 'string')
      await tool('join_room', { token, id: roomId })
      return token
    }),
  )
  const guests = await Promise.all(
    Array.from({ length: 13 }, async (_, i) => {
      const api = (await browser.newContext()).request
      await send(api, { type: 'name', name: '참가자' + (i + 1) })
      await send(api, { type: 'join', id: roomId })
      return api
    }),
  )
  await seats.nth(15).waitFor()
  await fit(320, 568)
  assert.equal(await page.locator('.seat [aria-label="AI"]').count(), 2)
  assert.equal(await page.locator('.seat.self [aria-label="AI"]').count(), 0)
  await tap('참가자 목록')
  assert.equal(await page.locator('.roster [aria-label="AI"]').count(), 2)
  await tap('닫기')
  await drag(seats.first(), seats.nth(4))
  await page.waitForFunction(() => document.querySelectorAll('.seat')[4]?.classList.contains('self'))
  await page.reload({ waitUntil: 'domcontentloaded' })
  await seats.nth(15).waitFor()
  await seats.nth(4).filter({ hasText: '방장' }).waitFor()
  await tap('게임 시작')
  await tap('시작하기')
  await page.locator('.countdown').waitFor()
  offset += 3100
  await page.locator('.privacy').waitFor()
  await tap('역할 닫기')
  offset += 7200
  await tap('첫 대통령 랜덤 뽑기')
  await page.locator('.broadcast.drawn').waitFor()
  await page.locator('.event.drawn').waitFor()
  await page.locator('.name .sign.president').waitFor()
  await tap('참가자 목록')
  await page.getByText(/첫 대통령 랜덤 추첨 ·/).waitFor()
  await tap('게임 끝내고 역할 공개')
  await tap('취소')
  await tap('게임 끝내고 역할 공개')
  await tap('게임 끝내기')
  await page.getByText('게임 종료 · 역할 공개').waitFor()
  assert.equal(await page.locator('.avatar .role').count(), 16)
  assert.equal((await get(guests[0])).room!.game!.reason, 'stopped')
  await page.reload()
  await tap('대기실로 돌아가기')
  await button('게임 시작').waitFor()
  assert.equal(await seats.count(), 16)
  assert.equal((await get(guests[0])).room!.game, null)
  await tap('게임 시작')
  await tap('시작하기')
  await page.locator('.countdown').waitFor()
  offset += 10500
  await page.locator('.seat.self.selectable').tap()
  await tap('확인')
  await button('참가자1').tap()
  await tap('확인')
  await button('찬성').waitFor()
  assert.deepEqual(await page.locator('.ballots .choice span').allInnerTexts(), ['찬성', '반대'])
  await fit(320, 568)
  await fit(568, 320)
  await fit(390, 844)
  await drag(button('찬성'))
  await page.getByText('투표 완료', { exact: false }).waitFor()
  await context.setOffline(true)
  await page.locator('.reconnecting').waitFor()
  assert.equal(await seats.count(), 16)
  assert(await seats.first().isVisible())
  assert.equal(await page.locator('.cover').count(), 0)
  await page.evaluate(() => {
    window.dispatchEvent(new PageTransitionEvent('pagehide'))
    window.dispatchEvent(new PageTransitionEvent('pageshow'))
  })
  assert(await seats.first().isVisible())
  await Promise.all(
    bots.map(async (token) => {
      const { revision } = await tool('get_state', { token })
      await tool('vote', { token, revision, vote: 'ja' })
    }),
  )
  await Promise.all(guests.map((api) => send(api, { type: 'vote', vote: 'ja' })))
  await context.setOffline(false)
  const cards = page.locator('.cards button')
  await cards.nth(2).waitFor()
  assert.equal(await page.locator('.avatar .ballot').count(), 16)
  assert.equal(await page.locator('.name > .sign:first-child').count(), 2)
  assert(
    await page.locator('.avatar .ballot').evaluateAll((cards) =>
      cards.every((card) => {
        const seat = card.closest('.seat')!.getBoundingClientRect()
        const r = card.getBoundingClientRect()
        return Math.abs(r.left + r.right - seat.left - seat.right) < 2
      }),
    ),
  )
  const cabinet = (await get(context.request)).room!
  const allies = cabinet.game!.allies
  assert.equal(await page.locator('.avatar .affiliation').count(), allies.length)
  for (const ally of allies) {
    const seat = seats.nth(cabinet.players.findIndex((p) => p.id === ally.id))
    assert.equal(await seat.locator('.affiliation').innerText(), ally.role === 'hitler' ? '히틀' : '파시')
  }
  const self = page.locator('.seat.self')
  assert(Math.abs((await center(self)).x - (await center(page.locator('.stage'))).x) < 1)
  assert.equal(
    (await self.boundingBox())!.y,
    Math.max(...(await seats.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().y)))),
  )
  const hand = await cards.evaluateAll((items) => items.map((item) => item.getAttribute('aria-label')))
  await page.reload({ waitUntil: 'domcontentloaded' })
  await cards.nth(2).waitFor()
  assert.deepEqual(
    await cards.evaluateAll((items) => items.map((item) => item.getAttribute('aria-label'))),
    hand,
  )
  await fit(320, 568)
  await tap('정책 카드 더미')
  await page.getByText('입법 중 3장').waitFor()
  await tap('닫기')
  await tap('정책 시행 기록')
  await page.getByText('아직 시행된 정책이 없어요.').waitFor()
  await tap('닫기')
  await cards.first().tap()
  if (await button('버리기').count()) await tap('버리기')
  await cards.first().waitFor({ state: 'detached' })
  assert.equal((await get(context.request)).room!.game!.phase, 'chancellor')
  await send(guests[0], { type: 'enact', index: 0, confirmed: true })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.locator('.slot.done').tap()
  const record = page.locator('dialog tr.selected td')
  assert.equal(await record.nth(0).textContent(), 'R1')
  assert.equal(await record.nth(2).textContent(), '방장')
  assert.equal(await record.nth(3).textContent(), '참가자1')
  await tap('닫기')
  for (const token of bots) await tool('end_session', { token })
  await button('게임 시작').waitFor()
  await page.locator('.seat [aria-label="AI"]').first().waitFor({ state: 'detached' })
  assert.equal(await seats.count(), 14)
  assert.deepEqual(escaped, [])
  assert.deepEqual(errors, [])
  console.log('16명 · AI 배지와 세션 정리 · 터치 재배치와 투표 · 작은 화면 · 통신 복구 · 손패 복원 확인')
} finally {
  await mcp.close()
  await browser.close()
  server.stop(true)
  store.close()
}
