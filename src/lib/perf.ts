// Leistungsentwicklung Ausdauer: Effizienz bei lockerem Puls und Bestwerte.
import { isInterval } from './categories'
import { zoneLimits } from './zones'
import type { AppConfig, EnduranceData, Session } from './types'

export interface EffPoint {
  s: Session
  date: string
  value: number // Laufen: Sekunden pro km, Velo: Watt, umgerechnet auf den Bezugspuls
}

const HR_SPAN = 15 // nur Einheiten nahe am Bezugspuls, sonst wird die Umrechnung ungenau

/**
 * Tempo bzw. Leistung bei gleichem Puls: Wird der Wert bei gleichem Puls besser, wächst die Grundlage.
 * Nur gleichmässige Einheiten: keine Intervalle, Läufe ab 25 min ohne viele Höhenmeter, Velo ab 45 min mit Leistungsmesser.
 */
export function efficiency(list: Session[], sport: 'run' | 'ride', cfg: AppConfig): { ref: number; points: EffPoint[] } {
  const ref = zoneLimits(sport, cfg).easy
  const points: EffPoint[] = []
  for (const s of list) {
    const e = s.endurance
    const min = e?.movingTimeMin ?? 0
    if (s.type !== sport || s.status !== 'done' || !e?.avgHr || Math.abs(e.avgHr - ref) > HR_SPAN || isInterval(s)) continue
    if (sport === 'run') {
      const km = e.distanceKm ?? 0
      if (min < 25 || km < 3 || (e.elevationM ?? 0) / km > 15) continue
      points.push({ s, date: s.date, value: ((min * 60) / km) * (e.avgHr / ref) })
    } else if (min >= 45 && e.deviceWatts && e.avgWatts) points.push({ s, date: s.date, value: e.avgWatts * (ref / e.avgHr) })
  }
  return { ref, points: points.sort((a, b) => a.date.localeCompare(b.date)) }
}

export type BestKind = 'bestRun' | 'bestW' | 'bestClimb'
export interface Best {
  value: number
  s: Session
}
/** Bester Wert je Strecke bzw. Dauer ab einem Datum. Laufen: kleinste Zeit, sonst grösster Wert. */
export function bests(list: Session[], kind: BestKind, from: string): Map<number, Best> {
  const out = new Map<number, Best>()
  for (const s of list) {
    if (s.status !== 'done' || s.date < from) continue
    for (const [k, value] of Object.entries((s.endurance as EnduranceData | undefined)?.[kind] ?? {})) {
      const cur = out.get(Number(k))
      if (!cur || (kind === 'bestRun' ? value < cur.value : value > cur.value)) out.set(Number(k), { value, s })
    }
  }
  return out
}

/** Geschätzte FTP: 95 % der besten 20 Minuten. */
export const ftpOf = (w20: number) => Math.round(w20 * 0.95)

/** Höchster 20-Minuten-Puls: Anhaltspunkt für den Schwellenpuls, wenn die 20 Minuten wirklich hart waren. */
export function topHr20(list: Session[], ride: boolean): Session | undefined {
  return list
    .filter((s) => s.endurance?.hr20 && s.section === 'endurance' && (s.type === 'ride') === ride)
    .sort((a, b) => b.endurance!.hr20! - a.endurance!.hr20!)[0]
}
