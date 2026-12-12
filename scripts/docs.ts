import { $ } from 'bun'
import { normalizeBasePath } from '../server/config'

const base = normalizeBasePath(process.env.BASE_PATH)
await $`docusaurus build docs --out-dir ../dist/docs`.env({
  ...process.env,
  BASE_PATH: base,
  NO_UPDATE_NOTIFIER: '1',
})

// Keep the app's self-only script policy. Docusaurus emits small inline
// theme and base-path checks, so serve these like its other scripts.
const scripts = new Map<string, string>()
for (const path of new Bun.Glob('dist/docs/**/*.html').scanSync('.')) {
  const html = await Bun.file(path).text()
  const result = html.replace(/<script(?: data-rh="true")?>([\s\S]*?)<\/script>/g, (_, source: string) => {
    const hash = new Bun.CryptoHasher('sha256').update(source).digest('hex').slice(0, 16)
    const file = '/docs/assets/js/inline-' + hash + '.js'
    scripts.set(file, source)
    return '<script src="' + base + file + '"></script>'
  })
  await Bun.write(path, result)
}
for (const [file, source] of scripts) await Bun.write('dist' + file, source)
