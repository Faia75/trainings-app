import type { ClimbType, EnduranceType, HealthType, Section, Session, SessionType } from './types'

export interface TypeInfo {
  label: string
  color: string
  section: Section
  icon: string
}

export const TYPES: Record<SessionType, TypeInfo> = {
  boulder: { label: 'Bouldern', color: '#22c55e', section: 'climbing', icon: '🧗' },
  board: { label: 'Board', color: '#ef4444', section: 'climbing', icon: '🟥' },
  finger: { label: 'Fingerkraft', color: '#a855f7', section: 'climbing', icon: '✋' },
  technique: { label: 'Technik', color: '#3b82f6', section: 'climbing', icon: '🎯' },
  rope: { label: 'Seilklettern', color: '#f97316', section: 'climbing', icon: '🪢' },
  strength: { label: 'Kraft', color: '#94a3b8', section: 'climbing', icon: '🏋️' },
  mobility: { label: 'Mobilität', color: '#facc15', section: 'health', icon: '🧘' },
  stretch: { label: 'Dehnen', color: '#e879f9', section: 'health', icon: '🤸' },
  prevention: { label: 'Prävention', color: '#fbbf24', section: 'health', icon: '🛡️' },
  physio: { label: 'Physio', color: '#7dd3fc', section: 'health', icon: '🩺' },
  rehab: { label: 'Knie-Rehab', color: '#ec4899', section: 'health', icon: '🦵' },
  ride: { label: 'Rennrad', color: '#06b6d4', section: 'endurance', icon: '🚴' },
  run: { label: 'Laufen', color: '#84cc16', section: 'endurance', icon: '🏃' },
  xcski: { label: 'Langlauf', color: '#6366f1', section: 'endurance', icon: '⛷️' },
  skitour: { label: 'Skitour', color: '#14b8a6', section: 'endurance', icon: '🎿' },
  hike: { label: 'Berg / Wandern', color: '#a16207', section: 'endurance', icon: '🥾' },
  other: { label: 'Sonstiges', color: '#78716c', section: 'endurance', icon: '•' },
}

export const CLIMB_TYPES: ClimbType[] = ['boulder', 'board', 'finger', 'technique', 'rope', 'strength']
export const HEALTH_TYPES: HealthType[] = ['mobility', 'stretch', 'prevention', 'physio', 'rehab']
export const ENDURANCE_TYPES: EnduranceType[] = ['ride', 'run', 'xcski', 'skitour', 'hike', 'other']

/** Standardfarben, falls eigene Farben zurückgesetzt werden. */
export const DEFAULT_COLORS = Object.fromEntries(Object.entries(TYPES).map(([k, v]) => [k, v.color])) as Record<SessionType, string>
const COLORS_KEY = 'ta-colors'

/** Eigene Farben anwenden (aus config.json, lokal zwischengespeichert für schnellen Start). */
export function applyColors(colors: Partial<Record<SessionType, string>> = {}) {
  for (const k of Object.keys(TYPES) as SessionType[]) TYPES[k].color = colors[k] ?? DEFAULT_COLORS[k]
  localStorage.setItem(COLORS_KEY, JSON.stringify(colors))
}
try {
  applyColors(JSON.parse(localStorage.getItem(COLORS_KEY) ?? '{}'))
} catch {
  /* ignorieren */
}

export const typeInfo = (t: SessionType): TypeInfo => TYPES[t] ?? TYPES.other

export const STATUS_LABEL = { planned: 'Geplant', done: 'Erledigt', skipped: 'Ausgelassen' } as const
export const INTENSITY_LABEL = { easy: 'Locker', moderate: 'Mittel', hard: 'Hart' } as const

/** Strava sport_type -> unsere Kategorien. */
export function mapStravaSport(sport: string): SessionType {
  const s = sport.toLowerCase()
  if (s.includes('ride') || s.includes('cycl')) return 'ride'
  if (s.includes('run')) return 'run'
  if (s.includes('nordicski') || s.includes('nordic')) return 'xcski'
  if (s.includes('backcountry') || s.includes('alpineski')) return 'skitour'
  if (s.includes('hike') || s.includes('walk') || s.includes('snowshoe')) return 'hike'
  if (s.includes('climb')) return 'boulder'
  return 'other'
}

export function sessionColor(s: Session) {
  return typeInfo(s.type).color
}

export const ALL_TYPES: SessionType[] = [...CLIMB_TYPES, ...ENDURANCE_TYPES, ...HEALTH_TYPES]
export const typesOf = (s: 'all' | Section): SessionType[] =>
  s === 'climbing' ? CLIMB_TYPES : s === 'endurance' ? ENDURANCE_TYPES : s === 'health' ? HEALTH_TYPES : ALL_TYPES
export const SECTION_LABEL: Record<Section, string> = { climbing: 'Klettern', endurance: 'Ausdauer', health: 'Mobilität & Physio' }
