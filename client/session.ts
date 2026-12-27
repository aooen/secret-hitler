import { t, locale, applyLanguageHeader } from './i18n'
import { get, writable } from 'svelte/store'
import type { Snapshot, Action, RequestBody } from '../shared/types'

export const state = writable<Snapshot | null>(null)
export const covered = writable(true)
export const busy = writable(false)
export const notice = writable('')
export const editingName = writable(false)
export const clockOffset = writable(0)

let flashTimer: ReturnType<typeof setTimeout>
export function flash(text: string) {
  notice.set(text)
  clearTimeout(flashTimer)
  flashTimer = setTimeout(() => notice.set(''), 2600)
}

let reading: AbortController | undefined
let timer: ReturnType<typeof setTimeout>
let lastSync = 0
let writing = false
let wake = 0
const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function update(snapshot: Snapshot, leave = false) {
  const prev = get(state)
  if (prev?.room && !snapshot.room && !leave) {
    const previousId = prev.room.id
    const stillOpen = snapshot.rooms.some((room) => room.id === previousId)
    flash(stillOpen ? get(t)('session.left') : get(t)('session.closed'))
  }
  if (
    prev?.room?.game &&
    prev.room.game.phase !== 'end' &&
    snapshot.room?.id === prev.room.id &&
    !snapshot.room.game
  ) {
    flash(get(t)('session.returned'))
  }
  if (snapshot.room || prev?.me.id !== snapshot.me.id) editingName.set(false)
  lastSync = Date.now()
  clockOffset.set(snapshot.now - lastSync)
  state.set(snapshot)
}

function schedule(ms?: number) {
  clearTimeout(timer)
  if (document.hidden || writing) return
  const room = get(state)?.room
  const phase = room?.game?.phase
  const interval = phase === 'countdown' || phase === 'reveal' ? 200 : room?.game ? 550 : room ? 850 : 1800
  timer = setTimeout(refresh, ms ?? interval)
}

export async function refresh() {
  if (writing || document.hidden) return
  clearTimeout(timer)
  reading?.abort()
  const controller = (reading = new AbortController())
  const sent = Date.now()
  const timeout = setTimeout(() => controller.abort(), 4200)
  const room = get(state)?.room
  const query = room && !get(covered) ? `?roomId=${room.id}&version=${room.version}` : ''
  try {
    const response = await fetch('./api/state' + query, { signal: controller.signal, cache: 'no-store' })
    if (!response.ok) throw Error()
    const data = response.status === 204 ? null : ((await response.json()) as Snapshot)
    if (reading !== controller) return
    if (Date.now() - sent > 3500) {
      covered.set(true)
      return
    }
    applyLanguageHeader(response.headers.get('Content-Language'))
    if (data) update(data)
    else lastSync = Date.now()
    covered.set(document.hidden)
  } catch {
    if (reading === controller) covered.set(true)
  } finally {
    clearTimeout(timeout)
    if (reading === controller) {
      reading = undefined
      schedule(get(covered) ? 850 : undefined)
    }
  }
}

// A single writer preempts reads. Reuse the exact request after an uncertain
// delivery, even when the response vanished after the SQLite commit.
export async function send(action: Action): Promise<boolean> {
  if (writing || get(covered)) return false
  if (Date.now() - lastSync > 3500) {
    resume()
    return false
  }
  const room = get(state)?.room
  const request: RequestBody = {
    key: Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'),
    roomId: room?.id,
    version: room?.version,
    gameId: room?.game?.id,
    step: room?.game?.step,
    action,
  }
  writing = true
  busy.set(true)
  reading?.abort()
  reading = undefined
  clearTimeout(timer)
  let synced = false
  const generation = wake
  try {
    for (let attempt = 0; attempt < 5; attempt++) {
      const ctl = new AbortController()
      const sent = Date.now()
      const timeout = setTimeout(() => ctl.abort(), 4500)
      try {
        const response = await fetch('./api/action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept-Language': get(locale) },
          body: JSON.stringify(request),
          signal: ctl.signal,
        })
        if (response.status >= 500) throw Error()
        const result = await response.json()
        if (!response.ok) {
          flash(result.error || get(t)('session.changed'))
          return false
        }
        synced = generation === wake && Date.now() - sent < 3500
        if (synced) update(result, action.type === 'leave')
        if (action.type === 'name') editingName.set(false)
        return true
      } catch {
        covered.set(true)
        await delay(500 + attempt * 250)
      } finally {
        clearTimeout(timeout)
      }
    }
    flash(get(t)('session.check'))
    return false
  } finally {
    writing = false
    busy.set(false)
    covered.set(!synced || document.hidden)
    schedule(synced ? undefined : 0)
  }
}

function suspend() {
  wake++
  covered.set(true)
  reading?.abort()
  reading = undefined
  clearTimeout(timer)
}

function resume() {
  suspend()
  void refresh()
}

export function connect() {
  const onVisibility = () => (document.hidden ? suspend() : resume())
  const guard = setInterval(() => {
    if (lastSync && Date.now() - lastSync > 3500 && !get(covered)) {
      covered.set(true)
      if (!reading && !writing) void refresh()
    }
  }, 500)
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('pagehide', suspend)
  window.addEventListener('pageshow', resume)
  window.addEventListener('online', resume)
  window.addEventListener('offline', resume)
  void refresh()
  return () => {
    clearInterval(guard)
    document.removeEventListener('visibilitychange', onVisibility)
    window.removeEventListener('pagehide', suspend)
    window.removeEventListener('pageshow', resume)
    window.removeEventListener('online', resume)
    window.removeEventListener('offline', resume)
    suspend()
  }
}
