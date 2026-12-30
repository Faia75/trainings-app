// Ein Urteil für den Tag, überall dasselbe: normal, locker oder Pause, mit höchstens drei Gründen.
// Schmerz geht immer vor. HRV und Ruhepuls zählen nur als Verlauf und nie allein.
import { addDays, fmtDuration } from './dates'
import { sleepGrade, vitalTrend, type HealthDay } from './health'
import { isLegPart, loadRows, loadsPart, partLabel, PARTS, trackedParts, type Checks } from './injuries'
import { advise, limitsOf, type DayCheck } from './readiness'
import { acwr } from './stats'
import type { AppConfig, BodyPart, Session, SessionType } from './types'
import { typeInfo } from './categories'

export type Level = 'normal' | 'easy' | 'rest'
export interface Verdict {
  level?: Level // ohne = Tages-Check fehlt noch
  title: string
  reasons: string[]
}
const MAX_REASONS = 3
/** Ab so viel mehr als im Schnitt der letzten vier Wochen zählt die Last als Grund. */
const HIGH_LOAD = 1.5

export const loadPain = (c: DayCheck, p: BodyPart) => c[p] ?? 0

export function dayVerdict(day: string, check: DayCheck, vitals: Record<string, HealthDay>, sessions: Session[], cfg: AppConfig): Verdict {
  const lim = limitsOf(cfg)
  const slept = vitals[day]?.sleepMin
  const sleep = check.sleep ?? (slept ? sleepGrade(slept) : undefined)

  // 1. Schmerz
  const pains = PARTS.map((p) => {
    const v = loadPain(check, p.key)
    const sign = p.key === 'finger' && check.sharp ? 'stechend' : p.key === 'knee' && check.swollen ? 'geschwollen' : ''
    const stop = !!sign || v >= (p.leg ? lim.kneeStop : lim.fingerStop)
    const easy = v >= (p.leg ? lim.kneeNoRun : lim.fingerEasy)
    return { p, v, stop, easy: easy || stop, text: `${p.label} ${sign || `${v}/10`}` }
  }).filter((x) => x.easy)
  const stops = pains.filter((x) => x.stop).sort((a, b) => b.v - a.v)
  if (stops.length) {
    const legs = stops.some((x) => x.p.leg)
    const arms = stops.some((x) => !x.p.leg)
    const all = [...stops, ...pains.filter((x) => !x.stop)].map((x) => x.text)
    return { level: 'rest', title: legs && arms ? 'Pause' : legs ? 'Pause für die Beine' : stops.every((x) => x.p.key === 'back' || x.p.key === 'other') ? 'Pause' : 'Pause für Finger und Arme', reasons: all.slice(0, MAX_REASONS) }
  }

  // 2. Schlaf und Müdigkeit, 3. Verlauf und Last (nur zusammen mit etwas anderem)
  const strong = [sleep === 3 && (slept && check.sleep === undefined ? `Nur ${fmtDuration(slept)} geschlafen` : 'Schlecht geschlafen'), check.tired === 3 && 'Sehr müde'].filter((x): x is string => !!x)
  const trend = vitalTrend(day, vitals)
  const load = acwr(sessions, addDays(day, -1), () => true, cfg)
  const heavy = load.ready && load.ratio !== null && load.ratio > HIGH_LOAD
  const soft = [
    trend.low && trend.text!,
    heavy && `${Math.round((load.ratio! - 1) * 100)} % mehr Belastung als sonst`,
    check.tired === 2 && 'Etwas müde',
  ].filter((x): x is string => !!x)

  const known = check.tired !== undefined && check.finger !== undefined && check.knee !== undefined && sleep !== undefined
  const because = [...pains.map((x) => x.text), ...strong, ...soft].slice(0, MAX_REASONS)
  if (strong.length === 2 && (trend.low || heavy)) return { level: 'rest', title: 'Pause', reasons: because }
  if (pains.length || strong.length || soft.length >= 2) return { level: 'easy', title: 'Heute locker', reasons: because }
  if (!known) return { title: 'Noch offen', reasons: [...soft, 'Füll den Tages-Check aus, dann siehst du hier, was heute passt'].slice(0, MAX_REASONS) }
  return { level: 'normal', title: 'Normal trainieren', reasons: ['Kein Schmerz über deinen Grenzen', ...(soft.length ? soft : [trend.text ?? 'Schlaf und Belastung wie gewohnt'])].slice(0, MAX_REASONS) }
}

export interface SportLight {
  type: SessionType
  color: 'green' | 'amber' | 'red' | 'none'
  text: string
}
/** So weit zurück zählen die Erfahrungen mit einer Sportart. */
const LOOK_BACK = 56
const MIN_UNITS = 3
/** Ohne Plan: was heute je Sportart geht, aus dem Tages-Check und den Reaktionen der letzten acht Wochen. */
export function sportLights(day: string, check: DayCheck, sessions: Session[], checks: Checks, cfg: AppConfig): SportLight[] {
  const from = addDays(day, -LOOK_BACK)
  const lim = limitsOf(cfg)
  const parts = [...new Set<BodyPart>([...trackedParts(cfg), 'finger'])]
  const recent = sessions.filter((s) => s.status === 'done' && s.section !== 'health' && s.date >= from && s.date <= day && !['strength', 'campus', 'technique'].includes(s.type))
  const count = new Map<SessionType, number>()
  for (const s of recent) count.set(s.type, (count.get(s.type) ?? 0) + 1)
  return [...count].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([type]) => {
    const own = parts.filter((p) => loadsPart(p, { type, durationMin: Infinity }))
    const rows = own.flatMap((part) => loadRows(sessions, checks, part, isLegPart(part) ? lim.kneeNoRun : lim.fingerEasy, from).filter((r) => r.type === type).map((r) => ({ part, r })))
    const probe = { id: 'probe', date: day, section: typeInfo(type).section, type, status: 'planned', title: '', intensity: 'moderate' } as Session
    const today = advise(probe, check, [], cfg)
    if (today?.action === 'skip') return { type, color: 'red', text: `heute nicht (${today.why})` }
    const react = rows.filter((x) => x.r.reactMin !== undefined).sort((a, b) => a.r.reactMin! - b.r.reactMin!)[0]
    if (react) return { type, color: 'amber', text: `${partLabel(react.part)} reagierte bisher ab ${fmtDuration(react.r.reactMin)}` }
    const calm = rows.sort((a, b) => b.r.n - a.r.n)[0]
    if (today?.why && !['Schlecht geschlafen', 'Sehr müde'].some((x) => today.why.startsWith(x))) return { type, color: 'amber', text: `vorsichtig (${today.why})` }
    if (calm && calm.r.n >= MIN_UNITS) return { type, color: 'green', text: `bisher ruhig bis ${fmtDuration(Math.min(...rows.map((x) => x.r.calmMax ?? Infinity)))}` }
    return { type, color: 'none', text: calm ? `erst ${calm.r.n} mal mit Schmerzangabe` : 'noch keine Schmerzangaben' }
  })
}
