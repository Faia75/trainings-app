// Wo genau schmerzt es? Finger mit Glied und Hand, Knie mit Seite und Ort.
import { addDays, fromISO } from './dates'
import type { BodyPart } from './types'

export type Finger = 'thumb' | 'index' | 'middle' | 'ring' | 'little'
export type FingerJoint = 'tip' | 'mid' | 'a2' | 'base'
export interface FingerSpot {
  hand: 'L' | 'R'
  finger: Finger
  joint: FingerJoint
}
export interface KneeSpot {
  side: 'L' | 'R' | 'both'
  at?: 'front' | 'inner' | 'outer' | 'back'
}
export const FINGERS: [Finger, string][] = [['thumb', 'Daumen'], ['index', 'Zeigefinger'], ['middle', 'Mittelfinger'], ['ring', 'Ringfinger'], ['little', 'Kleiner Finger']]
export const JOINTS: [FingerJoint, string][] = [['tip', 'Endgelenk'], ['mid', 'Mittelgelenk'], ['a2', 'Grundglied (Ringband A2)'], ['base', 'Grundgelenk']]
export const KNEE_SIDES: [KneeSpot['side'], string][] = [['L', 'links'], ['R', 'rechts'], ['both', 'beide']]
export const KNEE_AT: [NonNullable<KneeSpot['at']>, string][] = [['front', 'vorn'], ['inner', 'innen'], ['outer', 'aussen'], ['back', 'hinten']]
const of = <T extends string>(l: [T, string][], k?: T) => l.find((x) => x[0] === k)?.[1] ?? ''

export const fingerText = (s: FingerSpot) => `${of(FINGERS, s.finger)} ${s.hand === 'L' ? 'links' : 'rechts'}, ${of(JOINTS, s.joint)}`
export const kneeText = (s: KneeSpot) => [of(KNEE_SIDES, s.side), of(KNEE_AT, s.at)].filter(Boolean).join(', ')

interface Check {
  finger?: number
  knee?: number
  fingerSpot?: FingerSpot
  kneeSpot?: KneeSpot
}
/** Zuletzt angegebene Stelle der letzten zwei Wochen: gilt als Vorschlag, bis du etwas anderes wählst. */
export function lastSpot<K extends 'fingerSpot' | 'kneeSpot'>(checks: Record<string, Check>, day: string, k: K): Check[K] {
  for (let i = 1; i <= 14; i++) {
    const v = checks[addDays(day, -i)]?.[k]
    if (v) return v
  }
  return undefined
}

export interface Lasting {
  part: BodyPart
  since: string
  name: string // z.B. "Ringfinger rechts"
}
const WEEK = 7
/**
 * Dieselbe Stelle schmerzt seit mehr als einer Woche, ohne zwei schmerzfreie Angaben hintereinander.
 * Tage ohne Angabe zählen weder dafür noch dagegen, mindestens drei Angaben braucht es.
 */
export function lastingPain(checks: Record<string, Check>, day: string): Lasting[] {
  const same = (part: 'finger' | 'knee', c: Check, ref: string) =>
    part === 'finger' ? !c.fingerSpot || `${c.fingerSpot.hand}${c.fingerSpot.finger}` === ref : !c.kneeSpot || c.kneeSpot.side === ref
  return (['finger', 'knee'] as const).flatMap((part) => {
    const now = checks[day]
    const spot = part === 'finger' ? now?.fingerSpot : now?.kneeSpot
    if (!now?.[part] || !spot) return []
    const ref = 'finger' in spot ? `${spot.hand}${spot.finger}` : spot.side
    let since = day
    let n = 0
    let calm = 0
    for (let i = 0; i <= 60 && calm < 2; i++) {
      const d = addDays(day, -i)
      const v = checks[d]?.[part]
      if (v === undefined) continue
      if (v > 0 && same(part, checks[d], ref)) {
        since = d
        n++
        calm = 0
      } else calm++
    }
    if (n < 3 || (fromISO(day).getTime() - fromISO(since).getTime()) / 864e5 <= WEEK) return []
    const name = 'finger' in spot ? `${of(FINGERS, spot.finger)} ${spot.hand === 'L' ? 'links' : 'rechts'}` : `Knie ${spot.side === 'both' ? 'beidseitig' : of(KNEE_SIDES, spot.side)}`
    return [{ part, since, name }]
  })
}
