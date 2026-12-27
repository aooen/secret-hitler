import type { Translate } from '../shared/locale'

// MCP validation can also supply an already localized explanation.
export function localizeError(message: string, t: Translate) {
  return message.startsWith('error.') ? t(message) : message
}
