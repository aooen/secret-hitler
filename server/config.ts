// Use an empty prefix for the root. Only literal path segments are allowed
// because the prefix is used in Hono routes, redirects and cookie paths.
export function normalizeBasePath(value = '/') {
  const path = value.trim().replace(/\/$/, '')
  if (!path) return ''
  if (
    !/^([/][A-Za-z0-9._~-]+)+$/.test(path) ||
    path.split('/').some((part) => part === '.' || part === '..')
  ) {
    throw new Error('BASE_PATH에는 / 또는 /hitler 형식의 경로를 입력하세요.')
  }
  return path
}
