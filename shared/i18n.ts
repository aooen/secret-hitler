import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createTranslator, type Catalogs } from './locale'
export { negotiateLocale } from './locale'

// The server and browser build discover the same set of translation files.
const dir = join(import.meta.dir, 'locales')
export const locales: Catalogs = Object.fromEntries(
  readdirSync(dir)
    .filter((file) => /^[a-z]{2,3}(-[a-z0-9]+)*\.json$/i.test(file))
    .sort()
    .map((file) => [file.slice(0, -5), JSON.parse(readFileSync(join(dir, file), 'utf8'))]),
)

export const translator = (locale: string) => createTranslator(locales, locale)
