// Konstanten und Helfer für Boulder-/Routen-Erfassung.
import type { AppConfig, ClimbResult, ClimbType, Gym, Problem, Steepness } from './types'

export interface GymColor {
  key: string
  hex: string
  ink: string
}
/** Alle Griff-Farben, die eine Halle verwenden kann. */
export const PALETTE: GymColor[] = [
  { key: 'weiss', hex: '#f8fafc', ink: '#111' },
  { key: 'gelb', hex: '#facc15', ink: '#2b2200' },
  { key: 'orange', hex: '#f97316', ink: '#2a1000' },
  { key: 'grün', hex: '#22c55e', ink: '#05230f' },
  { key: 'mint', hex: '#6ee7b7', ink: '#022c22' },
  { key: 'türkis', hex: '#14b8a6', ink: '#022c22' },
  { key: 'blau', hex: '#3b82f6', ink: '#fff' },
  { key: 'hellblau', hex: '#7dd3fc', ink: '#082f49' },
  { key: 'violett', hex: '#8b5cf6', ink: '#fff' },
  { key: 'pink', hex: '#f472b6', ink: '#2a0717' },
  { key: 'rot', hex: '#ef4444', ink: '#fff' },
  { key: 'braun', hex: '#92400e', ink: '#fff' },
  { key: 'grau', hex: '#9ca3af', ink: '#111' },
  { key: 'schwarz', hex: '#111827', ink: '#fff' },
]
export const colorInfo = (key?: string) => PALETTE.find((c) => c.key === key)

/** Standard: Farbcode des Elys (leicht -> schwer). */
export const DEFAULT_GYMS: Gym[] = [{ id: 'elys', name: 'Elys', colors: ['grün', 'blau', 'gelb', 'rot', 'weiss', 'schwarz', 'pink'] }]
export const gymsOf = (c: AppConfig): Gym[] => (c.gyms?.length ? c.gyms : DEFAULT_GYMS)
export const gymOf = (c: AppConfig, id?: string): Gym => gymsOf(c).find((g) => g.id === id) ?? gymsOf(c)[0]
/** Farben einer Halle in ihrer Reihenfolge (leicht -> schwer). */
export const gymColors = (g: Gym): GymColor[] => g.colors.map((k) => colorInfo(k)).filter((x): x is GymColor => !!x)
/** Schwierigkeit 0..1 innerhalb der Halle (für Vergleiche über Hallen hinweg). */
export const colorRank = (key: string | undefined, g: Gym) => {
  const i = g.colors.indexOf(key ?? '')
  return i < 0 ? -1 : i / Math.max(1, g.colors.length - 1)
}
/** Rückwärtskompatibel: Elys-Farben. */
export const GYM_COLORS = gymColors(DEFAULT_GYMS[0])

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
  blocks: { label: 'Top mit Blocks', icon: '⏸', color: '#38bdf8', ink: '#04263a' },
  project: { label: 'Projekt', icon: '✗', color: '#475569', ink: '#fff' },
}
export const resultsFor = (t: ClimbType): ClimbResult[] => (t === 'rope' ? ['onsight', 'flash', 'redpoint', 'blocks', 'project'] : ['flash', 'top', 'project'])

export const STYLE_TAGS = ['Crimp', 'Sloper', 'Pinch', 'Pocket', 'Dyno', 'Kompression', 'Heel/Toe', 'Mantle', 'Technisch', 'Ausdauer']

/** Ergebnis eines Problems, auch für ältere Einträge ohne result. */
export const resultOf = (p: Problem): ClimbResult => p.result ?? (p.sent ? 'top' : 'project')

/** Anzeige des Ergebnisses, z.B. "Top, 2 Blocks". */
export const resultLabel = (p: Problem) => {
  const r = resultOf(p)
  const n = p.blocks ?? 1
  return r === 'blocks' ? `Top, ${n} ${n === 1 ? 'Block' : 'Blocks'}` : RESULT_INFO[r].label
}

/** Routen, die bis oben geklettert wurden, aber mit Reinsitzen ins Seil (zählen nicht als geschafft). */
export const withBlocks = (ps: Problem[]) => ps.filter((p) => resultOf(p) === 'blocks').length

/** Kurzlabel: "rot · 6c" bzw. "7a". */
export const problemLabel = (p: Problem) => [p.color, p.grade].filter(Boolean).join(' · ') || '?'
