import type { Power, Role } from '../shared/types'

export const roles: Record<Role, string> = {
  liberal: '자유당원',
  fascist: '파시스트',
  hitler: '히틀러',
}
export const parties = ['liberal', 'fascist'] as const
export const policies = { liberal: '자유정책', fascist: '파시스트 정책' }
export const powers: Record<Power, string> = {
  investigate: '충성심 조사',
  peek: '정책 미리보기',
  special: '특별 선거',
  execute: '처형',
}
export const symbols: Record<Power, string> = {
  investigate: 'lucide:search',
  peek: 'lucide:layers',
  special: 'lucide:vote',
  execute: 'lucide:skull',
}
