import { safeSet } from './idb'
import type { ClimbType, EnduranceType, Group, HealthType, Section, Session, SessionType } from './types'

export interface TypeInfo {
  label: string
  color: string
  section: Section
  icon: string
}

export const TYPES: Record<SessionType, TypeInfo> = {
  boulder: { label: 'Bouldern', color: '#22c55e', section: 'climbing', icon: '🧗' },
  board: { label: 'Board', color: '#ef4444', section: 'climbing', icon: '🔲' },
  finger: { label: 'Fingerkraft', color: '#a855f7', section: 'climbing', icon: '✋' },
  technique: { label: 'Technik', color: '#3b82f6', section: 'climbing', icon: '🎯' },
  rope: { label: 'Seilklettern', color: '#f97316', section: 'climbing', icon: '🪢' },
  strength: { label: 'Kraft', color: '#94a3b8', section: 'climbing', icon: '🏋️' },
  campus: { label: 'Campusboard', color: '#f59e0b', section: 'climbing', icon: '🪜' },
  mobility: { label: 'Mobilität', color: '#facc15', section: 'health', icon: '🧘' },
  stretch: { label: 'Dehnen', color: '#e879f9', section: 'health', icon: '🤸' },
  prevention: { label: 'Prävention', color: '#fbbf24', section: 'health', icon: '🛡️' },
  physio: { label: 'Physio', color: '#7dd3fc', section: 'health', icon: '🩺' },
  rehab: { label: 'Reha', color: '#ec4899', section: 'health', icon: '🩹' },
  ride: { label: 'Rennrad', color: '#06b6d4', section: 'endurance', icon: '🚴' },
  run: { label: 'Laufen', color: '#84cc16', section: 'endurance', icon: '🏃' },
  xcski: { label: 'Langlauf', color: '#6366f1', section: 'endurance', icon: '⛷️' },
  skitour: { label: 'Skitour', color: '#14b8a6', section: 'endurance', icon: '🎿' },
  piste: { label: 'Ski Piste', color: '#c084fc', section: 'endurance', icon: '🚡' },
  hike: { label: 'Berg / Wandern', color: '#a16207', section: 'endurance', icon: '🥾' },
  other: { label: 'Sonstiges', color: '#78716c', section: 'endurance', icon: '•' },
}

export const CLIMB_TYPES: ClimbType[] = ['boulder', 'board', 'finger', 'campus', 'technique', 'rope', 'strength']
export const HEALTH_TYPES: HealthType[] = ['mobility', 'stretch', 'prevention', 'physio', 'rehab']
export const ENDURANCE_TYPES: EnduranceType[] = ['ride', 'run', 'xcski', 'skitour', 'hike', 'piste', 'other']

/** Standardfarben, falls eigene Farben zurückgesetzt werden. */
export const DEFAULT_COLORS = Object.fromEntries(Object.entries(TYPES).map(([k, v]) => [k, v.color])) as Record<SessionType, string>
const COLORS_KEY = 'ta-colors'

/** Eigene Farben anwenden (aus config.json, lokal zwischengespeichert für schnellen Start). */
export function applyColors(colors: Partial<Record<SessionType, string>> = {}) {
  for (const k of Object.keys(TYPES) as SessionType[]) TYPES[k].color = colors[k] ?? DEFAULT_COLORS[k]
  safeSet(COLORS_KEY, JSON.stringify(colors))
}
try {
  applyColors(JSON.parse(localStorage.getItem(COLORS_KEY) ?? '{}'))
} catch {
  /* ignorieren */
}

export const typeInfo = (t: SessionType): TypeInfo => TYPES[t] ?? TYPES.other

const LEG = new Set<string | undefined>([undefined, 'hip', 'knee', 'ankle'])
/** Symbol einer Einheit: Reha am Bein zeigt ein Bein, ohne Körperstelle gilt das Knie. */
export const sessionIcon = (s: Pick<Session, 'type' | 'part'>) => (s.type === 'rehab' && LEG.has(s.part) ? '🦵' : typeInfo(s.type).icon)

export const STATUS_LABEL = { planned: 'Geplant', done: 'Erledigt', skipped: 'Ausgelassen' } as const
export const INTENSITY_LABEL = { easy: 'Locker', moderate: 'Mittel', hard: 'Hart' } as const

/** Einträge auf den heutigen Stand bringen: Bereich immer aus der Kategorie, Skifahren auf der Piste ist keine Skitour. */
export function normalize(s: Session): Session {
  const type = s.type === 'skitour' && /alpineski|snowboard/i.test(s.endurance?.sportType ?? '') ? 'piste' : s.type
  const section = TYPES[type] && type !== 'strength' ? TYPES[type].section : s.section
  return type === s.type && section === s.section ? s : { ...s, type, section }
}

// ---------- Gruppen (Alle-Ansicht) und Intervalle ----------
export const GROUPS: { key: Group; label: string; icon: string }[] = [
  { key: 'climbing', label: 'Klettern', icon: '🧗' },
  { key: 'endurance', label: 'Ausdauer', icon: '🚴' },
  { key: 'health', label: 'Mobilität & Physio', icon: '🧘' },
  { key: 'strength', label: 'Kraft', icon: '🏋️' },
]
export const DEFAULT_GROUP_COLORS: Record<Group, string> = { climbing: '#22c55e', endurance: '#06b6d4', health: '#facc15', strength: '#94a3b8' }
const groupColors: Record<Group, string> = { ...DEFAULT_GROUP_COLORS }
const GROUP_KEY = 'ta-group-colors'
export function applyGroupColors(c: Partial<Record<Group, string>> = {}) {
  for (const g of Object.keys(DEFAULT_GROUP_COLORS) as Group[]) groupColors[g] = c[g] ?? DEFAULT_GROUP_COLORS[g]
  safeSet(GROUP_KEY, JSON.stringify(c))
}
try {
  applyGroupColors(JSON.parse(localStorage.getItem(GROUP_KEY) ?? '{}'))
} catch {
  /* ignorieren */
}
export const groupOf = (s: Pick<Session, 'type' | 'section'>): Group => (s.type === 'strength' ? 'strength' : s.section)
export const groupColor = (g: Group) => groupColors[g]
export const groupLabel = (g: Group) => GROUPS.find((x) => x.key === g)!.label

export const INTERVAL_COLOR = '#ef4444'
const INTERVAL_RE = /intervall|interval|\b\d+\s*[x×]\s*\d+|vo2|schwelle|threshold|sweet ?spot|anaerob|fartlek|hiit|sprints?\b|30\/30|surge|blasts|pyramide/i

/** Intervall-Einheit? Manuell gesetzt, sonst Strava-Workout-Typ, Titel oder Rundenmuster. */
export function isInterval(s: Session): boolean {
  if (s.interval !== undefined) return s.interval
  if (s.section !== 'endurance' || s.type === 'strength') return false
  if (s.steps?.some((x) => (x.reps ?? 1) > 1 && x.zone >= 4)) return true
  const e = s.endurance
  if (e?.workoutType === 3 || e?.workoutType === 12) return true
  if (INTERVAL_RE.test(s.title)) return true
  // Manuell gedrückte Runden mit stark wechselndem Tempo (keine Auto-Runden à 1 km)
  const laps = (e?.laps ?? []).filter((l) => l.sec > 20)
  if ((s.type === 'run' || s.type === 'ride') && laps.length >= 5) {
    const auto = laps.filter((l) => Math.abs(l.distM - 1000) < 15 || Math.abs(l.distM - 5000) < 30).length / laps.length
    const sp = laps.map((l) => l.distM / l.sec)
    const mean = sp.reduce((a, b) => a + b, 0) / sp.length
    const cv = Math.sqrt(sp.reduce((a, b) => a + (b - mean) ** 2, 0) / sp.length) / mean
    if (auto < 0.6 && cv >= 0.2) return true
  }
  return false
}

/** Farbe einer Einheit: in der Alle-Ansicht nach Gruppe, sonst nach Kategorie. Intervalle behalten ihre Farbe und bekommen einen roten Blitz. */
export function sessionColor(s: Session, mode: 'all' | Section = 'climbing') {
  return mode === 'all' ? groupColor(groupOf(s)) : typeInfo(s.type).color
}

export const ALL_TYPES: SessionType[] = [...CLIMB_TYPES, ...ENDURANCE_TYPES, ...HEALTH_TYPES]
export const typesOf = (s: 'all' | Section): SessionType[] =>
  s === 'climbing' ? CLIMB_TYPES : s === 'endurance' ? ENDURANCE_TYPES : s === 'health' ? HEALTH_TYPES : ALL_TYPES
export const SECTION_LABEL: Record<Section, string> = { climbing: 'Klettern', endurance: 'Ausdauer', health: 'Mobilität & Physio' }
