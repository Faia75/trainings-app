// Haltephase eines Zugs aus der Kraftkurve (10 Hz): wie lange und mit welcher Kraft wirklich gehalten wurde.
import { cleanCurve } from './forceCurve'
import { loadFor } from './fingerSteps'
import type { FingerBlock, FingerResult } from './types'

const HZ = 10
/** Ab diesem Anteil des Ziels zählt eine Zehntelsekunde als gehalten. */
const IN_TARGET = 0.9
/** So lange darf das Anziehen dauern, ohne dass es als fehlende Haltezeit zählt. */
export const RAMP_SEC = 1.5

export interface Hold {
  holdKg: number // Schnitt vom Erreichen des Ziels bis zum Loslassen
  holdSec: number // Sekunden im Zielbereich
}

const round1 = (v: number) => Math.round(v * 10) / 10
const mean = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0)

/** Haltephase einer Kurve. Ohne Ziel (Tests, freie Züge) gilt der eigene Peak als Bezug. */
export function holdOf(raw: number[], target?: number): Hold {
  const curve = cleanCurve(raw)
  const peak = Math.max(0, ...curve)
  const min = target ? target * IN_TARGET : peak * 0.8
  const on = curve.map((kg) => kg > 0 && kg >= min)
  const from = on.indexOf(true)
  // Ziel nie erreicht: Kraft nach dem Anziehen, aber keine Haltezeit
  if (from < 0) return { holdKg: round1(mean(curve.slice(RAMP_SEC * HZ).filter((kg) => kg > peak * 0.2))), holdSec: 0 }
  return { holdKg: round1(mean(curve.slice(from, on.lastIndexOf(true) + 1))), holdSec: round1(on.filter(Boolean).length / HZ) }
}

/** Sekunden, in denen überhaupt gezogen wurde. */
export function loadedSec(raw: number[]): number {
  const curve = cleanCurve(raw)
  const peak = Math.max(0, ...curve)
  return round1(curve.filter((kg) => kg > peak * 0.2).length / HZ)
}

/** Gespeicherte Haltephase, bei älteren Einheiten aus der Kurve nachgerechnet. */
export function holdOfRep(r: FingerResult, b: FingerBlock): Hold | undefined {
  if (r.holdSec !== undefined && r.holdKg !== undefined) return { holdSec: r.holdSec, holdKg: r.holdKg }
  return r.curve?.length ? holdOf(r.curve, loadFor(b, r.hand ?? 'both')) : undefined
}

export const isOpenGrip = (b: Pick<FingerBlock, 'grip'>) => b.grip === 'open hand'

/** Nötige Sekunden im Ziel: Zugdauer ohne Anziehen. Der offene Griff braucht alles davon, sonst reichen 90 %. */
export const needSec = (b: Pick<FingerBlock, 'grip' | 'hangSec'>) => round1(Math.max(b.hangSec / 2, b.hangSec - RAMP_SEC) * (isOpenGrip(b) ? 1 : 0.9))

/** War der Zug im Ziel? undefined = kein Ziel oder keine Messwerte. */
export function repHit(r: FingerResult, b: FingerBlock): boolean | undefined {
  const target = loadFor(b, r.hand ?? 'both')
  const h = holdOfRep(r, b)
  if (!target || !h) return undefined
  return h.holdKg >= target * 0.95 && h.holdSec >= needSec(b)
}
