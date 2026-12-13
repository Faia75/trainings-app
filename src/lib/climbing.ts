// Konstanten und Helfer für Boulder-/Routen-Erfassung.
import type { ClimbResult, ClimbType, Problem, Steepness } from './types'

/** Farben der Boulderhalle, von leicht nach schwer. */
export const GYM_COLORS: { key: string; hex: string; ink: string }[] = [
  { key: 'grün', hex: '#22c55e', ink: '#05230f' },
  { key: 'blau', hex: '#3b82f6', ink: '#fff' },
  { key: 'gelb', hex: '#facc15', ink: '#2b2200' },
  { key: 'rot', hex: '#ef4444', ink: '#fff' },
  { key: 'weiss', hex: '#f8fafc', ink: '#111' },
  { key: 'schwarz', hex: '#111827', ink: '#fff' },
  { key: 'pink', hex: '#f472b6', ink: '#2a0717' },
]
export const colorInfo = (key?: string) => GYM_COLORS.find((c) => c.key === key)
export const colorRank = (key?: string) => GYM_COLORS.findIndex((c) => c.key === key)

export const GRADES = ['4a', '4b', '4c', '5a', '5a+', '5b', '5b+', '5c', '5c+', '6a', '6a+', '6b', '6b+', '6c', '6c+', '7a', '7a+', '7b', '7b+', '7c', '7c+', '8a', '8a+', '8b', '8b+', '8c']

export const STEEPNESS: { key: Steepness; label: string; short: string }[] = [
  { key: 'slab', label: 'Slab', short: 'Slab' },
  { key: 'vertical', label: 'Senkrecht', short: 'Senkrecht' },
  { key: 'slight', label: 'Leicht überhängend', short: 'Leicht über.' },
  { key: 'overhang', label: 'Überhang', short: 'Überhang' },
]
export const steepLabel = (k?: Steepness) => STEEPNESS.find((s) => s.key === k)?.label

export const RESULT_INFO: Record<ClimbResult, { label: string; icon: string; color: string; ink: string }> = {
  onsight: { label: 'Onsight', icon: '👁', color: '#a855f7', ink: '#fff' },
  flash: { label: 'Flash', icon: '⚡', color: '#facc15', ink: '#000' },
  top: { label: 'Top', icon: '✓', color: '#22c55e', ink: '#05230f' },
  redpoint: { label: 'Rotpunkt', icon: '●', color: '#ef4444', ink: '#fff' },
  project: { label: 'Projekt', icon: '✗', color: '#475569', ink: '#fff' },
}
export const resultsFor = (t: ClimbType): ClimbResult[] => (t === 'rope' ? ['onsight', 'flash', 'redpoint', 'project'] : ['flash', 'top', 'project'])

export const STYLE_TAGS = ['Crimp', 'Sloper', 'Pinch', 'Pocket', 'Dyno', 'Kompression', 'Heel/Toe', 'Mantle', 'Technisch', 'Ausdauer']

/** Ergebnis eines Problems, auch für ältere Einträge ohne result. */
export const resultOf = (p: Problem): ClimbResult => p.result ?? (p.sent ? 'top' : 'project')

/** Kurzlabel: "rot · 6c" bzw. "7a". */
export const problemLabel = (p: Problem) => [p.color, p.grade].filter(Boolean).join(' · ') || '?'
