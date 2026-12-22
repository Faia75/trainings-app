// Ablauf eines Fingertrainings: aus den Blöcken werden einzelne Schritte (Zug, Pause, Handwechsel).
import type { FingerBlock } from './types'

export type Step =
  | { kind: 'prep'; sec: number; label: string }
  | { kind: 'work'; sec: number; block: number; set: number; rep: number; hand: 'left' | 'right' | 'both' }
  | { kind: 'rest'; sec: number; label: string }

export const SWITCH = 'Hand wechseln'

/** Last für eine Hand: Crimpblock-Gewicht bzw. Tindeq-Ziel (pro Hand), sonst Zusatzgewicht. */
export const loadFor = (b: FingerBlock, hand: string) =>
  hand === 'left' ? (b.kgL ?? b.targetKg) : hand === 'right' ? (b.kgR ?? b.targetKg) : (b.targetKg ?? b.kgL)
const PREP_SEC = 5
const BLOCK_REST_SEC = 120

export function buildSteps(blocks: FingerBlock[]): Step[] {
  const steps: Step[] = []
  blocks.forEach((b, bi) => {
    // Vor der ersten Übung kurz bereit machen, danach steckt die Vorbereitung in der Blockpause (kein extra Screen)
    if (bi > 0) steps.push({ kind: 'rest', sec: (b.blockRestSec ?? BLOCK_REST_SEC) + PREP_SEC, label: `Pause vor: ${b.name}` })
    else steps.push({ kind: 'prep', sec: PREP_SEC, label: b.name })
    const sw = b.switchSec ?? 5
    const swap = () => sw > 0 && steps.push({ kind: 'rest', sec: sw, label: SWITCH })
    for (let set = 0; set < b.sets; set++) {
      if (b.hand === 'eachSet') {
        // Satz komplett links, Handwechsel, Satz komplett rechts
        for (const hand of ['left', 'right'] as const) {
          for (let rep = 0; rep < b.reps; rep++) {
            steps.push({ kind: 'work', sec: b.hangSec, block: bi, set, rep, hand })
            if (rep < b.reps - 1 && b.restSec > 0) steps.push({ kind: 'rest', sec: b.restSec, label: 'Pause' })
          }
          if (hand === 'left') swap()
        }
        if (set < b.sets - 1) steps.push({ kind: 'rest', sec: b.setRestSec || b.restSec, label: 'Satzpause' })
        continue
      }
      for (let rep = 0; rep < b.reps; rep++) {
        if (b.hand === 'each') {
          steps.push({ kind: 'work', sec: b.hangSec, block: bi, set, rep, hand: 'left' })
          swap()
          steps.push({ kind: 'work', sec: b.hangSec, block: bi, set, rep, hand: 'right' })
        } else {
          const hand = b.hand === 'alternate' ? (rep % 2 === 0 ? 'left' : 'right') : b.hand === 'both' ? 'both' : b.hand
          steps.push({ kind: 'work', sec: b.hangSec, block: bi, set, rep, hand })
        }
        const lastRep = rep === b.reps - 1
        const lastSet = set === b.sets - 1
        if (lastRep && lastSet) continue
        const rest = lastRep ? b.setRestSec || b.restSec : b.restSec
        if (rest > 0) steps.push({ kind: 'rest', sec: rest, label: lastRep ? 'Satzpause' : 'Pause' })
      }
    }
  })
  return steps
}

/** Wie lange "Weiter" vor dem nächsten Zug noch wartet. */
export const SKIP_LEAD_SEC = 5
/** Letzte Sekunden vor dem Zug: Countdown rot. */
export const SOON_SEC = 10
/** Ziel während des Trainings anpassen: Block mit allen Lasten um adj % skaliert. */
export const scaleBlock = (b: FingerBlock, adj: number): FingerBlock => {
  if (!adj) return b
  const f = 1 + adj / 100
  const r = (x?: number) => (x == null ? x : Math.round(x * f * 10) / 10)
  return { ...b, targetKg: r(b.targetKg), kgL: r(b.kgL), kgR: r(b.kgR), pct: b.pct ? Math.round(b.pct * f) : b.pct }
}

/** Dauer eines Fingertrainings in Minuten, inklusive Pausen. */
export const blocksMin = (blocks: FingerBlock[]) => Math.max(1, Math.round(buildSteps(blocks).reduce((a, s) => a + s.sec, 0) / 60))

/** Aufwärm- und Einstiegsblöcke: zählen nicht als Trainingsreiz und werden nie gekürzt oder gesteigert. */
export const isWarmup = (b: Pick<FingerBlock, 'name'>) => /aufwärm|einziehen|einstieg/i.test(b.name)
