import { derived } from 'svelte/store'
import { t } from './i18n'
import type { Power } from '../shared/types'

export const roles = derived(t, (translate) => ({
  liberal: translate('role.liberal'),
  fascist: translate('role.fascist'),
  hitler: translate('role.hitler'),
}))
export const parties = ['liberal', 'fascist'] as const
export const policies = derived(t, (translate) => ({
  liberal: translate('policy.liberal'),
  fascist: translate('policy.fascist'),
}))
export const powers = derived(t, (translate) => ({
  investigate: translate('power.investigate'),
  peek: translate('power.peek'),
  special: translate('power.special'),
  execute: translate('power.execute'),
}))
export const symbols: Record<Power, string> = {
  investigate: 'lucide:search',
  peek: 'lucide:layers',
  special: 'lucide:vote',
  execute: 'lucide:skull',
}
