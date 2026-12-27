import { locales } from '../shared/i18n'
import { compile } from 'svelte/compiler'
import { cp, mkdir, rm } from 'node:fs/promises'
import { $ } from 'bun'

await rm('dist', { recursive: true, force: true })
await mkdir('dist')
await cp('public', 'dist', { recursive: true })
await cp('LICENSE', 'dist/licenses/mit.txt')
await cp('node_modules/pretendard/dist/web/variable/woff2/PretendardVariable.woff2', 'dist/pretendard.woff2')

// Icon names must appear as complete strings in the source (including conditional props).
const icons: Record<string, string> = {}
for (const family of ['lucide', 'boxicons']) {
  const pack = await Bun.file(`node_modules/@iconify-json/${family}/icons.json`).json()
  for await (const path of new Bun.Glob('client/**/*.{svelte,ts}').scan('.')) {
    const src = await Bun.file(path).text()
    for (const [id, name] of src.matchAll(new RegExp(family + ':([a-z0-9-]+)', 'g'))) {
      const icon = pack.icons[name] ?? pack.icons[pack.aliases?.[name]?.parent]
      if (!icon) throw Error('Unknown icon ' + id)
      icons[id] = icon.body
    }
  }
}
const styles = new Map<string, string>()
const result = await Bun.build({
  entrypoints: ['./client/main.ts'],
  outdir: 'dist',
  naming: 'app.js',
  target: 'browser',
  env: 'PUBLIC_*',
  conditions: ['svelte', 'browser'],
  define: {
    'process.env.NODE_ENV': '"production"',
    'process.env.PUBLIC_DEFAULT_LOCALE': JSON.stringify(process.env.PUBLIC_DEFAULT_LOCALE || 'en'),
    ICON_SVG: JSON.stringify(icons),
    LOCALE_CATALOGS: JSON.stringify(locales),
  },
  minify: true,
  plugins: [
    {
      name: 'svelte',
      setup(builder) {
        builder.onLoad({ filter: /\.svelte$/ }, async ({ path }) => {
          const compiled = compile(await Bun.file(path).text(), {
            filename: path,
            generate: 'client',
            css: 'external',
            dev: false,
          })
          if (compiled.css) styles.set(path, compiled.css.code)
          return { contents: compiled.js.code, loader: 'js' }
        })
      },
    },
  ],
})
if (!result.success) throw new AggregateError(result.logs)
const css = await Bun.file('client/app.css').text()
const combined =
  css +
  '\n' +
  [...styles.keys()]
    .sort()
    .map((k) => styles.get(k))
    .join('\n')
await $`${process.execPath} node_modules/@tailwindcss/cli/dist/index.mjs -i - -o dist/app.css --minify < ${Buffer.from(combined)}`
console.log(
  `Built ${Object.keys(icons).length} Iconify icons · ${Math.round(result.outputs[0].size / 1024)} KiB JS`,
)

const staticFiles = Array.from(new Bun.Glob('**/*').scanSync({ cwd: 'dist', onlyFiles: true }))
  .map((path) => path.replaceAll('\\', '/'))
  .filter((path) => path !== 'sw.js')
  .sort()
const hash = new Bun.CryptoHasher('sha256')
for (const file of staticFiles) hash.update(file).update(await Bun.file('dist/' + file).arrayBuffer())
const worker = await Bun.file('public/sw.js').text()
await Bun.write(
  'dist/sw.js',
  worker
    .replace('__REVISION__', hash.digest('hex').slice(0, 16))
    .replace('/*__ASSETS__*/ []', JSON.stringify(['./', ...staticFiles])),
)

// Build the manual after the game shell so the service worker never preloads documentation.
await import('./docs')
