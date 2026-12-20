// Gemeinsame Zeitraum-Wahl (Woche / Monat / Jahr) für Kalender und Auswertungen.
import { useEffect, useState } from 'react'
import { addDays, addMonths, fromISO, monthKey, shortDate, today, weekStart } from './dates'
import { isDone } from './stats'
import type { Session, SessionType } from './types'

export type Period = 'week' | 'month' | 'year'
export const PERIOD_LABEL: Record<Period, string> = { week: 'Woche', month: 'Monat', year: 'Jahr' }
const PER_LABEL: Record<Period, string> = { week: 'pro Woche', month: 'pro Monat', year: 'pro Jahr' }
export const perLabel = (p: Period) => PER_LABEL[p]
const KEY = 'ta-period'
const EVT = 'ta-period'

/** Zeitraum, der in allen Ansichten gleich bleibt (gespeichert in localStorage). */
export function usePeriod(): [Period, (p: Period) => void] {
  const [p, setP] = useState<Period>(() => (localStorage.getItem(KEY) as Period) || 'month')
  useEffect(() => {
    const on = () => setP((localStorage.getItem(KEY) as Period) || 'month')
    window.addEventListener(EVT, on)
    return () => window.removeEventListener(EVT, on)
  }, [])
  const set = (v: Period) => {
    localStorage.setItem(KEY, v)
    window.dispatchEvent(new Event(EVT))
  }
  return [p, set]
}

/** Umschalter; in den Übersichten (variant "range") mit "Diese Woche / Dieser Monat / Letzte 365 Tage". */
export function PeriodSwitch({ value, onChange, variant }: { value: Period; onChange: (p: Period) => void; variant?: 'range' }) {
  return (
    <div className="seg period">
      {(['week', 'month', 'year'] as Period[]).map((p) => (
        <button key={p} className={value === p ? 'on' : ''} onClick={() => onChange(p)}>
          {variant === 'range' ? recentLabel(p) : PERIOD_LABEL[p]}
        </button>
      ))}
    </div>
  )
}

const MON = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']

/** Beginn des Zeitraums, in dem iso liegt. */
export const periodStart = (p: Period, iso: string) => (p === 'week' ? weekStart(iso) : p === 'month' ? monthKey(iso) + '-01' : iso.slice(0, 4) + '-01-01')
/** Beginn des nächsten / vorherigen Zeitraums. */
export const periodShift = (p: Period, start: string, n: number) =>
  p === 'week' ? addDays(start, 7 * n) : p === 'month' ? addMonths(monthKey(start), n) + '-01' : `${Number(start.slice(0, 4)) + n}-01-01`
export const periodEnd = (p: Period, start: string) => addDays(periodShift(p, start, 1), -1)

/** Wie viele Balken je Zeitraum im Verlauf gezeigt werden. */
export const BUCKETS: Record<Period, number> = { week: 12, month: 12, year: 4 }
/** Ab wann Daten geladen werden müssen, damit der Verlauf vollständig ist. */
export const historyStart = (p: Period) => periodShift(p, periodStart(p, today()), -(BUCKETS[p] - 1))

const bucketLabel = (p: Period, start: string) => (p === 'week' ? shortDate(start) : p === 'month' ? MON[Number(start.slice(5, 7)) - 1] : start.slice(0, 4))

/** Minuten pro Zeitraum und Typ (erledigte Einheiten), letzte BUCKETS[p] Zeiträume inkl. aktuellem. */
export function periodMinutes(sessions: Session[], p: Period, filter: (s: Session) => boolean = () => true) {
  const n = BUCKETS[p]
  const cur = periodStart(p, today())
  const starts = Array.from({ length: n }, (_, i) => periodShift(p, cur, i - (n - 1)))
  const rows = starts.map((s) => ({ start: s, label: bucketLabel(p, s), byType: {} as Partial<Record<SessionType, number>>, total: 0 }))
  const idx = new Map(starts.map((s, i) => [s, i]))
  for (const s of sessions) {
    if (!isDone(s) || !filter(s)) continue
    const i = idx.get(periodStart(p, s.date))
    if (i === undefined) continue
    const m = s.durationMin ?? 0
    rows[i].byType[s.type] = (rows[i].byType[s.type] ?? 0) + m
    rows[i].total += m
  }
  return rows
}

/**
 * Zeitraum für Kennzahlen in den Übersichten: aktuelle Woche (Mo bis heute), dieser Monat (1. bis heute)
 * oder die letzten 365 Tage.
 */
export function recentRange(p: Period): { from: string; to: string; days: number } {
  const to = today()
  const from = p === 'year' ? addDays(to, -364) : periodStart(p, to)
  return { from, to, days: Math.round((fromISO(to).getTime() - fromISO(from).getTime()) / 86400000) + 1 }
}
export const recentLabel = (p: Period) => (p === 'week' ? 'Diese Woche' : p === 'month' ? 'Dieser Monat' : 'Letzte 365 Tage')
/** Geplant-vs.-gemacht-Zeitraum: ganze Woche bzw. ganzer Monat (inkl. noch Geplantem), sonst letzte 365 Tage. */
export function planRange(p: Period) {
  if (p === 'year') return recentRange(p)
  const from = periodStart(p, today())
  return { from, to: periodEnd(p, from) }
}
