// Schlaf, Ruhepuls und HRV: von der Uhr (über intervals.icu) oder von Hand im Tages-Check.
import { addDays } from './dates'

export interface HealthDay {
  sleepMin?: number // Schlafdauer der letzten Nacht
  restHr?: number // Ruhepuls
  hrv?: number // HRV in ms
}

/** So viele Tage zurück zählen für den eigenen Schnitt. */
export const HEALTH_DAYS = 28
/** So viele Tage lädt die App für den Verlauf. */
export const HEALTH_LOAD = 90
const MIN_DAYS = 7

/** "health/2027-01-04.json" -> Datum */
export const healthFile = (path: string) => /^health\/(\d{4}-\d{2}-\d{2})\.json$/.exec(path)?.[1]

/** Zahlen können je nach Quelle als Text oder mit Komma ankommen. */
const num = (v: unknown) => {
  const n = Number(String(v ?? '').replace(',', '.'))
  return Number.isFinite(n) && n > 0 ? n : undefined
}
export const cleanHealth = (d?: HealthDay): HealthDay => {
  const out: HealthDay = {}
  for (const k of ['sleepMin', 'restHr', 'hrv'] as const) {
    const v = num(d?.[k])
    if (v !== undefined) out[k] = Math.round(v)
  }
  return out
}

/** Werte der Uhr und von Hand Eingetragenes zusammen, von Hand hat Vorrang. */
export const mergeHealth = (health: Record<string, HealthDay>, checks: Record<string, HealthDay>): Record<string, HealthDay> =>
  Object.fromEntries([...new Set([...Object.keys(health), ...Object.keys(checks)])].map((d) => [d, { ...cleanHealth(health[d]), ...cleanHealth(checks[d]) }]))

export const mean = (l: { value: number }[]) => (l.length ? l.reduce((a, p) => a + p.value, 0) / l.length : undefined)

/** Schlafdauer als Stufe des Tages-Checks: 1 gut, 2 mittel, 3 schlecht (Startwerte 7 h und 6 h). */
export const sleepGrade = (min: number): 1 | 2 | 3 => (min >= 420 ? 1 : min >= 360 ? 2 : 3)

export interface HealthNote {
  text: string
  warn: boolean
}

/** Ruhepuls und HRV gegen den eigenen Schnitt der letzten vier Wochen. */
export function healthNotes(day: string, all: Record<string, HealthDay>): HealthNote[] {
  const cur = cleanHealth(all[day])
  const past = Object.entries(all)
    .filter(([d]) => d < day && d >= addDays(day, -HEALTH_DAYS))
    .map(([, h]) => cleanHealth(h))
  const mean = (k: 'restHr' | 'hrv') => {
    const l = past.map((h) => h[k]).filter((v): v is number => v !== undefined)
    return l.length >= MIN_DAYS ? l.reduce((a, b) => a + b, 0) / l.length : undefined
  }
  const out: HealthNote[] = []
  if (cur.restHr) {
    const m = mean('restHr')
    const diff = m && Math.round(cur.restHr - m)
    out.push({ text: `Ruhepuls ${cur.restHr}${m ? ` (dein Schnitt ${Math.round(m)})` : ''}`, warn: !!diff && diff >= 5 })
  }
  if (cur.hrv) {
    const m = mean('hrv')
    out.push({ text: `HRV ${cur.hrv} ms${m ? ` (dein Schnitt ${Math.round(m)})` : ''}`, warn: !!m && cur.hrv <= m * 0.8 })
  }
  return out
}

/** Stufen aus sleepGrade mit Farbe, gut zuerst. */
export const SLEEP_GRADES = [
  { key: 'g1', label: 'gut (ab 7 h)', color: '#22c55e' },
  { key: 'g2', label: 'mittel (ab 6 h)', color: '#fbbf24' },
  { key: 'g3', label: 'zu kurz', color: '#ef4444' },
]

export interface VitalTrend {
  low: boolean // HRV mehrere Tage tiefer oder Ruhepuls mehrere Tage höher als sonst
  text?: string // was auffällt, oder dass der Vergleich noch fehlt
}
const TREND_DAYS = 7
const TREND_MIN = 4
/**
 * Letzte sieben Tage gegen die vier Wochen davor. Ein einzelner Tag sagt bei HRV und Ruhepuls wenig,
 * darum zählt nur der Schnitt, und erst wenn er klar aus der üblichen Schwankung fällt.
 */
export function vitalTrend(day: string, all: Record<string, HealthDay>): VitalTrend {
  const values = (k: 'restHr' | 'hrv', from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, i) => cleanHealth(all[addDays(day, -from - i)])[k]).filter((v): v is number => v !== undefined)
  const avg = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length
  // Mittlerer Wert der letzten Tage: Eine einzelne schlechte Nacht kippt ihn nicht
  const mid = (l: number[]) => { const o = [...l].sort((a, b) => a - b); return (o[(o.length - 1) >> 1] + o[o.length >> 1]) / 2 }
  let compared = false
  let any = false
  for (const k of ['hrv', 'restHr'] as const) {
    const now = values(k, 0, TREND_DAYS - 1)
    const base = values(k, TREND_DAYS, TREND_DAYS + HEALTH_DAYS - 1)
    any ||= now.length > 0
    if (now.length < TREND_MIN || base.length < MIN_DAYS) continue
    compared = true
    const m = avg(base)
    const sd = Math.sqrt(avg(base.map((v) => (v - m) ** 2)))
    const cur = mid(now)
    const diff = cur - m
    if (k === 'hrv' && diff < -Math.max(sd / 2, m * 0.05)) return { low: true, text: `HRV seit Tagen tiefer (meist ${Math.round(cur)} statt ${Math.round(m)} ms)` }
    if (k === 'restHr' && diff > Math.max(sd / 2, 3)) return { low: true, text: `Ruhepuls seit Tagen höher (meist ${Math.round(cur)} statt ${Math.round(m)})` }
  }
  return { low: false, text: any && !compared ? 'HRV und Ruhepuls: noch kein Vergleich' : undefined }
}
