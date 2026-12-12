const base = (process.env.BASE_PATH || '/').trim().replace(/\/$/, '')

/** @type {import('@docusaurus/types').Config} */
const config = {
  title: 'Secret Hitler',
  url: 'https://ro.me.kr',
  baseUrl: `${base}/docs/`,
  trailingSlash: true,
  onBrokenLinks: 'throw',
  // Docusaurus emits both ESM and require.resolveWeak inside an ESM package.
  plugins: [
    () => ({
      name: 'generated-modules',
      configureWebpack: () => ({
        module: { rules: [{ test: /[\\/]\.docusaurus[\\/].*\.js$/, type: 'javascript/auto' }] },
      }),
    }),
  ],
  i18n: {
    defaultLocale: 'en',
    locales: ['en', 'ko'],
    localeConfigs: {
      en: { label: 'English' },
      ko: { label: '한국어' },
    },
  },
  presets: [
    [
      'classic',
      {
        docs: {
          path: 'content',
          routeBasePath: '/',
        },
        blog: false,
        pages: false,
        theme: { customCss: './theme.css' },
      },
    ],
  ],
  themeConfig: {
    navbar: {
      title: 'Secret Hitler',
      items: [
        { type: 'localeDropdown', position: 'right' },
        { href: 'https://github.com/aooen/secret-hitler', label: 'GitHub', position: 'right' },
      ],
    },
  },
}

export default config
