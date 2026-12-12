import type { Party, Power, Role } from './types'

export const initialDeck = { liberal: 6, fascist: 11 } as const

// Index is the number of seats minus five. The 11–16 seat extension uses
// the largest printed board. Hitler occupies a separate seat in all games.
const fascists = [1, 1, 2, 2, 3, 3, 3, 4, 4, 5, 5, 5]

export function distribution(n: number) {
  const fascist = fascists[n - 5]
  if (fascist === undefined) return { liberal: 0, fascist: 0 }
  return { liberal: n - fascist - 1, fascist }
}

export function powers(n: number): (Power | null)[] {
  return [
    n >= 9 ? 'investigate' : null,
    n >= 7 ? 'investigate' : null,
    n >= 7 ? 'special' : 'peek',
    'execute',
    'execute',
    null,
  ]
}

export function partyOf(role: Role): Party {
  return role === 'liberal' ? 'liberal' : 'fascist'
}

export function needsConfirmation(role: Role, hand: Party[], index: number): boolean {
  const own = partyOf(role)
  if (hand.length === 3) {
    return hand[index] === own && hand.filter((card) => card === own).length === 1
  }
  return hand.length === 2 && hand[index] !== own
}
