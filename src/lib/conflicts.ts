// Dieselbe Angabe auf zwei Geräten verschieden geändert: Die eigene gilt vorerst, die andere bleibt bis zur Antwort aufbewahrt.
import type { Path } from './merge'

export interface Conflict {
  key: string
  kind: 'session' | 'check'
  id: string // id der Einheit oder Datum des Tages-Checks
  title: string
  path: Path
  mine: unknown
  other: unknown
}
export const conflictKey = (kind: Conflict['kind'], id: string, path: Path) => `${kind}:${id}:${path.join('.')}`

const LABEL: Record<string, string> = {
  date: 'Datum', time: 'Uhrzeit', status: 'Status', title: 'Titel', durationMin: 'Dauer', rpe: 'RPE', intensity: 'Intensität', notes: 'Plantext', comment: 'Notiz', quality: 'Ausführung',
  exercises: 'Übungen', problems: 'Boulder und Routen', finger: 'Finger', campus: 'Campus', pain: 'Schmerz', adjusted: 'Anpassung', strava: 'Strava-Upload', location: 'Ort', steps: 'Ablauf', board: 'Board',
  sleep: 'Schlaf', tired: 'Müdigkeit', knee: 'Knie', knee1h: 'Knie 1 h danach', kneeNext: 'Knie am nächsten Morgen', elbow: 'Ellbogen', shoulder: 'Schulter', back: 'Rücken', wrist: 'Handgelenk', hip: 'Hüfte',
  ankle: 'Fuss', other: 'andere Stelle', answers: 'Antwort', results: 'Messungen', setsDetail: 'Sätze', done: 'erledigt', kg: 'Gewicht', reps: 'Wiederholungen', sec: 'Sekunden', sets: 'Sätze',
}
export const conflictLabel = (path: Path) =>
  path
    .map((k) => (typeof k === 'number' ? `${k + 1}` : LABEL[k]))
    .filter(Boolean)
    .join(', ') || 'Angabe'

const WORD: Record<string, string> = { planned: 'geplant', done: 'erledigt', skipped: 'ausgelassen', easy: 'locker', moderate: 'mittel', hard: 'hart' }
const SCALE: Record<string, string[]> = { sleep: ['', 'gut', 'mittel', 'schlecht'], tired: ['', 'frisch', 'etwas müde', 'sehr müde'] }
export function conflictValue(path: Path, v: unknown): string {
  if (v === undefined || v === null || v === '') return 'leer'
  if (v === true) return 'ja'
  if (v === false) return 'nein'
  if (Array.isArray(v)) return `${v.length} ${v.length === 1 ? 'Eintrag' : 'Einträge'}`
  if (typeof v === 'object') return 'andere Angaben'
  const k = String(path[path.length - 1])
  return SCALE[k]?.[Number(v)] ?? WORD[String(v)] ?? (k === 'durationMin' ? `${v} min` : String(v))
}
