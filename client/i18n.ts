import { derived, writable } from 'svelte/store'
import { createTranslator, negotiateLocale, type Catalogs } from '../shared/locale'

declare const LOCALE_CATALOGS: Catalogs
const catalogs = LOCALE_CATALOGS
const codes = Object.keys(catalogs)
export const languages = codes.map((code) => ({ code, name: catalogs[code].language }))
const storageKey = 'secret-hitler:locale:' + location.pathname
let preferred: string | undefined
try {
  const saved = localStorage.getItem(storageKey)
  if (saved && codes.includes(saved)) preferred = saved
} catch {
  // Private browsing can disable persistent storage.
}

const browser = navigator.languages?.join(',') || navigator.language
const fallback = process.env.PUBLIC_DEFAULT_LOCALE || 'en'
export const locale = writable(preferred ?? negotiateLocale(browser, codes, fallback))
export const t = derived(locale, (code) => createTranslator(catalogs, code))
export const art = derived(locale, (code) => (code === 'ko' ? './art/' : './art/en/'))

locale.subscribe((code) => {
  document.documentElement.lang = code
  document.title = catalogs[code]['rooms.title'] || catalogs.en['rooms.title']
  const icon = document.querySelector<HTMLLinkElement>('link[rel=icon]')
  if (icon) icon.href = code === 'ko' ? './art/logo.png' : './art/en/logo.png'
})

export function selectLanguage(code: string) {
  if (!codes.includes(code)) return
  preferred = code
  locale.set(code)
  try {
    localStorage.setItem(storageKey, code)
  } catch {
    // The in-memory preference still works.
  }
}

export function applyLanguageHeader(code: string | null) {
  if (!preferred && code && codes.includes(code)) locale.set(code)
}
