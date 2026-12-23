// Knie und Ausdauer: Welche Einheiten belasten das Knie, und ab welcher Dauer reagiert es danach?
import { typeInfo } from './categories'
import { addDays, fmtDuration, shortDate } from './dates'
import { isBlackrollOnly } from './strava'
import type { Session, SessionType } from './types'

type Checks = Record<string, { knee?: number }>

/** Ab dieser Dauer wird auch nach Rad und Langlauf nach dem Knie gefragt. */
export const LONG_MIN = 60

/** Einheiten, bei denen das Knie zählt: zu Fuss und auf Ski immer, Rad und Langlauf ab 1 h, dazu die Knie-Kraft. */
export const loadsKnee = (s: Pick<Session, 'type' | 'id' | 'title' | 'exercises' | 'durationMin'>) =>
  ['run', 'skitour', 'piste', 'hike'].includes(s.type) ||
  ((s.type === 'ride' || s.type === 'xcski') && (s.durationMin ?? 0) >= LONG_MIN) ||
  (s.type === 'rehab' && !isBlackrollOnly(s as Session))

/** Höchster Knieschmerz während und nach einer Einheit. Fehlt der Morgen danach, gilt der Tages-Check vom Folgetag. */
export function kneeAfter(s: Session, checks: Checks = {}): number | undefined {
  const v = [s.pain?.knee, s.pain?.knee1h, s.pain?.kneeNext ?? checks[addDays(s.date, 1)]?.knee].filter((x): x is number => x !== undefined)
  return v.length ? Math.max(...v) : undefined
}

export interface KneeRow {
  type: SessionType
  n: number
  worst: number
  calmMax?: number // längste Einheit ohne Reaktion, Minuten
  reactMin?: number // kürzeste Einheit mit Reaktion, Minuten
  last?: { s: Session; pain: number } // letzte Einheit mit Reaktion
}

/** Je Ausdauersport: bis zu welcher Dauer das Knie ruhig blieb und ab wann es reagierte (Schmerz ab `limit`). */
export function kneeRows(sessions: Session[], checks: Checks, limit: number, from: string): KneeRow[] {
  const out = new Map<SessionType, KneeRow>()
  const list = sessions.filter((s) => s.section === 'endurance' && s.status === 'done' && s.durationMin && s.date >= from).sort((a, b) => a.date.localeCompare(b.date))
  for (const s of list) {
    const pain = kneeAfter(s, checks)
    if (pain === undefined) continue
    const r = out.get(s.type) ?? { type: s.type, n: 0, worst: 0 }
    r.n++
    r.worst = Math.max(r.worst, pain)
    if (pain >= limit) {
      r.reactMin = Math.min(r.reactMin ?? Infinity, s.durationMin!)
      r.last = { s, pain }
    } else r.calmMax = Math.max(r.calmMax ?? 0, s.durationMin!)
    out.set(s.type, r)
  }
  return [...out.values()].sort((a, b) => b.n - a.n)
}

/** Hinweis für eine geplante Einheit, wenn das Knie im gleichen Sport in den letzten acht Wochen ab dieser Dauer reagiert hat. */
export function kneeHint(s: Session, all: Session[], checks: Checks, limit: number): { text: string; why: string } | undefined {
  if (s.section !== 'endurance' || !s.durationMin) return undefined
  const r = kneeRows(all, checks, limit, addDays(s.date, -56)).find((x) => x.type === s.type)
  if (!r?.last || r.reactMin === undefined || s.durationMin < r.reactMin) return undefined
  return {
    text: `Besser unter ${fmtDuration(r.reactMin)} bleiben`,
    why: `Knie ${r.last.pain}/10 nach ${fmtDuration(r.last.s.durationMin)} ${typeInfo(s.type).label} am ${shortDate(r.last.s.date)}`,
  }
}
