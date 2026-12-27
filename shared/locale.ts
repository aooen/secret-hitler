export type Catalogs = Record<string, Record<string, string>>
export type Translate = (key: string, values?: Record<string, string | number>) => string

// Try an exact tag first, then progressively less specific subtags (ko-KR → ko).
export function matchLocale(header: string | undefined, supported: string[]) {
  const choices = (header ?? '')
    .split(',')
    .map((part) => {
      const [tag, weight] = part.trim().split(/\s*;\s*/)
      const q = weight === undefined ? 1 : Number(/^q=(0(?:\.\d+)?|1(?:\.0+)?)$/i.exec(weight)?.[1])
      return { tag: tag.toLowerCase(), q }
    })
    .filter((item) => item.q > 0)
    .sort((a, b) => b.q - a.q)

  for (const choice of choices) {
    let tag = choice.tag
    while (tag) {
      const match = supported.find((code) => code.toLowerCase() === tag)
      if (match) return match
      const separator = tag.lastIndexOf('-')
      if (separator < 0) break
      tag = tag.slice(0, separator)
    }
  }
}

export function negotiateLocale(header: string | undefined, supported: string[], fallback?: string) {
  return matchLocale(header, supported) ?? matchLocale(fallback, supported) ?? 'en'
}

export function createTranslator(catalogs: Catalogs, locale: string): Translate {
  const messages = catalogs[locale] ?? catalogs.en
  return (key, values = {}) => {
    const text = messages[key] ?? catalogs.en[key] ?? key
    return text.replace(/\{(\w+)\}/g, (placeholder, name) =>
      Object.hasOwn(values, name) ? String(values[name]) : placeholder,
    )
  }
}
