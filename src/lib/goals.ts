// Ziele messbar machen: Messgrösse aus dem Text erkennen und den Stand aus den Einheiten lesen.
import { addDays, shortDate } from './dates'
import { isHabit } from './habits'
import { gradeValue } from './stats'
import type { AppConfig, Goal, GoalMetric, Problem, Project, Session, YearPhase } from './types'

const num = (s: string) => Number(s.replace(',', '.'))

export function metricOf(g: Goal): GoalMetric | undefined {
  if (g.metric === null) return undefined
  if (g.metric) return g.metric
  const t = g.text.toLowerCase()
  const km = /(\d+(?:[.,]\d+)?)\s*(?:km|kilometer)/.exec(t)
  if (km && /rad|velo|bike|ausfahrt/.test(t)) return { kind: 'ride', km: num(km[1]) }
  if (km && /lauf|joggen|rennen/.test(t)) return { kind: 'run', km: num(km[1]) }
  const grade = /\b(\d[abc]\+?)/.exec(t)
  if (grade && /board|tension|kilter|moon/.test(t)) {
    const angle = /(\d{2})\s*(?:°|grad)/.exec(t)
    return { kind: 'board', grade: grade[1], ...(angle ? { angle: Number(angle[1]) } : {}) }
  }
  if (/(one[ -]?arm|einarm)/.test(t) && /(pull|klimm|zug)/.test(t)) return { kind: 'pullup' }
  return undefined
}

export interface GoalState {
  now: string // Stand als Text
  goal: string
  pct?: number // 0–100
  note?: string
}

/** Lauf gilt als schmerzarm, wenn das Knie währenddessen und danach höchstens 2/10 meldet (Startwert). */
export const painFreeRun = (s: Session) =>
  s.pain?.knee !== undefined && Math.max(s.pain.knee, s.pain.knee1h ?? 0, s.pain.kneeNext ?? 0) <= 2

export function goalState(g: Goal, sessions: Session[]): GoalState | undefined {
  const m = metricOf(g)
  if (!m) return undefined
  const done = sessions.filter((s) => s.status === 'done')
  if (m.kind === 'pullup') {
    const log = [...(g.log ?? [])].sort((a, b) => a.date.localeCompare(b.date))
    if (!log.length) return { now: 'noch kein Wert', goal: 'ohne Hilfe', note: 'Trag ein, mit wie viel kg Entlastung ein sauberer Zug geht.' }
    const first = log[0].kg
    const last = log[log.length - 1]
    return { now: `${last.kg} kg Entlastung (${shortDate(last.date)})`, goal: 'ohne Hilfe', pct: last.kg <= 0 ? 100 : first > 0 ? Math.max(0, Math.round((1 - last.kg / first) * 100)) : undefined }
  }
  if (m.kind === 'board') {
    const best = done
      .filter((s) => s.type === 'board' && (!m.angle || s.board?.angle === m.angle))
      .flatMap((s) => (s.problems ?? []).filter((p) => p.sent && p.grade).map((p) => ({ p, s })))
      .sort((a, b) => gradeValue(b.p.grade) - gradeValue(a.p.grade))[0]
    const goal = `${m.grade}${m.angle ? ` bei ${m.angle}°` : ''}`
    if (!best) return { now: 'noch kein Boulder am Board erfasst', goal }
    const steps = gradeValue(m.grade) - gradeValue(best.p.grade)
    return {
      now: `${best.p.grade}${best.s.board?.angle ? ` bei ${best.s.board.angle}°` : ''} (${shortDate(best.s.date)})`,
      goal,
      pct: steps <= 0 ? 100 : undefined,
      note: steps > 0 ? `noch ${steps} Grad-Schritt${steps > 1 ? 'e' : ''}` : undefined,
    }
  }
  const list = done.filter((s) => s.type === m.kind && s.endurance?.distanceKm && (m.kind === 'ride' || painFreeRun(s)))
  const best = list.sort((a, b) => b.endurance!.distanceKm! - a.endurance!.distanceKm!)[0]
  if (!best)
    return { now: m.kind === 'run' ? 'noch kein Lauf mit Knie-Angabe bis 2/10' : 'noch keine Ausfahrt', goal: `${m.km} km`, pct: 0 }
  const km = best.endurance!.distanceKm!
  return { now: `${km.toFixed(1)} km (${shortDate(best.date)})`, goal: `${m.km} km`, pct: Math.min(100, Math.round((km / m.km) * 100)) }
}

export interface GoalWork {
  label: string
  last: number // Einheiten der letzten 4 Wochen
  next: number // geplant in den nächsten 4 Wochen
}

const PULL = /klimmz|pull.?up|rudern|\brow\b|latzug/i
/** Was auf ein Ziel einzahlt: zuerst die Einheiten selbst, dann die Zubringer. */
const WORK: Record<GoalMetric['kind'], { label: string; match: (s: Session) => boolean }[]> = {
  board: [
    { label: 'Board', match: (s) => s.type === 'board' },
    { label: 'Finger und Campus', match: (s) => s.type === 'finger' || s.type === 'campus' },
  ],
  pullup: [{ label: 'Zugkraft', match: (s) => s.type === 'campus' || !!s.exercises?.some((e) => PULL.test(e.name)) }],
  ride: [{ label: 'Rennrad', match: (s) => s.type === 'ride' }],
  run: [
    { label: 'Laufen', match: (s) => s.type === 'run' },
    { label: 'Knie-Kraft', match: (s) => s.type === 'rehab' && !isHabit(s) },
  ],
}

/** Wie viele Einheiten der letzten und nächsten vier Wochen zum Ziel passen. */
export function goalWork(g: Goal, sessions: Session[], t: string): GoalWork[] {
  const m = metricOf(g)
  if (!m) return []
  return WORK[m.kind].map(({ label, match }) => ({
    label,
    last: sessions.filter((s) => s.status === 'done' && s.date > addDays(t, -28) && s.date <= t && match(s)).length,
    next: sessions.filter((s) => s.status === 'planned' && s.date >= t && s.date < addDays(t, 28) && match(s)).length,
  }))
}

// ---------- Jahresübersicht ----------
/** Vorschlag, solange nichts eigenes eingetragen ist: grobe Schwerpunkte, kein Trainingsplan. */
export const DEFAULT_PHASES: YearPhase[] = [
  { id: 'winter', name: 'Winter', from: 12, to: 2, focus: 'Ausdauer-Grundlage auf Ski, Fingerkraft aufbauen' },
  { id: 'fruehling', name: 'Frühling', from: 3, to: 5, focus: 'Board und Projekte, Rad langsam steigern' },
  { id: 'sommer', name: 'Sommer', from: 6, to: 9, focus: 'Rennrad und Hochtouren, Fingerkraft erhalten' },
  { id: 'herbst', name: 'Herbst', from: 10, to: 11, focus: 'Erholen, dann Kraft und Zugkraft aufbauen' },
]
export const inPhase = (p: YearPhase, month: number) => (p.from <= p.to ? month >= p.from && month <= p.to : month >= p.from || month <= p.to)

// ---------- Boulder-Projekte ----------
export interface ProjectState {
  project: Project
  attempts: number
  days: number
  last?: string
  highpoint?: string
}
export function projectStates(cfg: AppConfig, sessions: Session[]): ProjectState[] {
  return (cfg.projects ?? []).map((project) => {
    const tries = sessions
      .filter((s) => s.status === 'done')
      .flatMap((s) => (s.problems ?? []).filter((p) => p.projectId === project.id).map((p) => ({ p, date: s.date })))
      .sort((a, b) => a.date.localeCompare(b.date))
    return {
      project,
      attempts: tries.reduce((a, t) => a + (t.p.attempts ?? 1), 0),
      days: new Set(tries.map((t) => t.date)).size,
      last: tries[tries.length - 1]?.date,
      highpoint: [...tries].reverse().find((t) => t.p.highpoint)?.p.highpoint,
    }
  })
}

/** Neue oder geschaffte Projekte aus einer Session in die Projektliste übernehmen. */
export function syncProjects(list: Project[] | undefined, problems: Problem[], date: string): Project[] | undefined {
  let changed = false
  const next = (list ?? []).map((p) => {
    if (p.sent || !problems.some((x) => x.projectId === p.id && x.sent)) return p
    changed = true
    return { ...p, sent: date }
  })
  return changed ? next : undefined
}
