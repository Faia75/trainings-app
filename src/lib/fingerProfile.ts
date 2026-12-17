// Fingerkraft-Profil: Maximalkraft (MVC) und Critical Force (CF) pro Hand.
// Blöcke mit pct/pctOf rechnen ihre Ziellast daraus aus (wie Zwift-Workouts in % der FTP).
import { today } from './dates'
import type { FingerBlock, FingerProfile, FingerResult, FingerTest } from './types'

type H = 'left' | 'right'
const half = (v: number) => Math.round(v * 2) / 2

export const refValue = (p: FingerProfile | undefined, ref: 'mvc' | 'cf', hand: H) =>
  p ? (ref === 'mvc' ? (hand === 'left' ? p.mvcL : p.mvcR) : hand === 'left' ? p.cfL : p.cfR) : undefined

export const refLabel = (ref?: 'mvc' | 'cf') => (ref === 'cf' ? 'CF' : 'MVC')

/** Ziellast pro Hand aus dem Profil; ohne Prozentangabe oder Profilwert bleibt der Block unverändert. */
export function resolveBlock(b: FingerBlock, p?: FingerProfile): FingerBlock {
  if (!b.pct || !b.pctOf) return b
  const l = refValue(p, b.pctOf, 'left')
  const r = refValue(p, b.pctOf, 'right')
  if (!l && !r) return b
  const kgL = l ? half((l * b.pct) / 100) : b.kgL
  const kgR = r ? half((r * b.pct) / 100) : b.kgR
  return { ...b, kgL, kgR }
}
export const resolveBlocks = (blocks: FingerBlock[], p?: FingerProfile) => blocks.map((b) => resolveBlock(b, p))

/** Auswertung der Test-Blöcke: MVC = bester Peak, CF = Ø der letzten 6 Wdh., W' = Impuls über CF. */
export function evaluateTests(blocks: FingerBlock[], results: FingerResult[], date = today(), sessionId?: string): FingerTest[] {
  const out: FingerTest[] = []
  blocks.forEach((b, bi) => {
    if (!b.test) return
    for (const hand of ['left', 'right'] as const) {
      const reps = results
        .filter((r) => r.block === bi && (r.hand === hand || (r.hand === 'both' && b.hand === hand)))
        .sort((a, c) => a.set - c.set || a.rep - c.rep)
      if (!reps.length) continue
      if (b.test === 'mvc') {
        out.push({ date, kind: 'mvc', hand, kg: Math.max(...reps.map((r) => r.peakKg)), sessionId })
      } else {
        if (reps.length < 12) continue // zu kurz für eine sinnvolle CF
        const last = reps.slice(-6)
        const cf = last.reduce((a, r) => a + r.avgKg, 0) / last.length
        const w = reps.reduce((a, r) => a + Math.max(0, r.avgKg - cf) * r.durationSec, 0)
        out.push({ date, kind: 'cf', hand, kg: Math.round(cf * 10) / 10, wPrime: Math.round(w), sessionId })
      }
    }
  })
  return out
}

/** Testergebnisse ins Profil übernehmen (neuester Wert gilt) und im Verlauf ablegen. */
export function applyTests(p: FingerProfile | undefined, tests: FingerTest[], edgeMm?: number): FingerProfile {
  const next: FingerProfile = { ...(p ?? {}) }
  for (const t of tests) {
    const L = t.hand === 'left'
    if (t.kind === 'mvc') next[L ? 'mvcL' : 'mvcR'] = t.kg
    else {
      next[L ? 'cfL' : 'cfR'] = t.kg
      next[L ? 'wL' : 'wR'] = t.wPrime
    }
  }
  const sid = tests[0]?.sessionId
  const hist = (next.history ?? []).filter((h) => !sid || h.sessionId !== sid)
  next.history = [...hist, ...tests].sort((a, b) => a.date.localeCompare(b.date))
  next.updated = tests[0]?.date ?? today()
  if (edgeMm) next.edgeMm = edgeMm
  return next
}
