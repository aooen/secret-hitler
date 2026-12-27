export const modes = [
  { key: 'secretHitler' },
  { key: 'publicLiberal' },
  { key: 'secretBallot' },
  { key: 'auditOffice' },
  { key: 'inquiry' },
  { key: 'countersign' },
  { key: 'sealedMinutes' },
] as const
export type Modes = Record<(typeof modes)[number]['key'], boolean>
export const defaultModes = Object.fromEntries(modes.map((m) => [m.key, false])) as Modes
