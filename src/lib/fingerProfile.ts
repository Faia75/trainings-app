// Fingerkraft-Profil: Maximalkraft (MVC) und Critical Force (CF) pro Hand.
// Blöcke mit pct/pctOf rechnen ihre Ziellast daraus aus (wie Zwift-Workouts in % der FTP).
import { today } from './dates'
import { holdOf, holdLabel } from './devices'
import type { FingerBlock, FingerProfile, FingerRef, FingerResult, FingerTest } from './types'

/** Welche Referenz gilt für einen Block? 'default' = Standard (Half Crimp), sonst Gerät:Griff:Griffart. */
export function refKey(b: Pick<FingerBlock, 'device' | 'hold' | 'grip' | 'refGrip'>) {
  const grip = b.refGrip ?? b.grip
  const h = holdOf(b.device, b.hold)
  if (!h || (h.primary && grip === 'half crimp')) return 'default'
  return `${b.device}:${b.hold}:${grip}`
}
export function refName(key: string) {
  if (key === 'default') return 'Half Crimp (Standard)'
  const [device, hold, grip] = key.split(':')
  const h = holdOf(device, hold)
  return h && h.kind === 'pinch' ? h.name : `${holdLabel(device, hold) ?? hold} · ${grip}`
}
export const refVals = (p: FingerProfile | undefined, key: string): FingerRef | undefined => (key === 'default' ? p : p?.refs?.[key])

type H = 'left' | 'right'
const half = (v: number) => Math.round(v * 2) / 2

export const refValue = (p: FingerRef | undefined, ref: 'mvc' | 'cf', hand: H) =>
  p ? (ref === 'mvc' ? (hand === 'left' ? p.mvcL : p.mvcR) : hand === 'left' ? p.cfL : p.cfR) : undefined

export const refLabel = (ref?: 'mvc' | 'cf') => (ref === 'cf' ? 'CF' : 'MVC')

/** Gleichen sich die Hände an? Standard ja: die stärkere Hand trainiert mit dem Wert der schwächeren. */
export const balances = (p?: FingerProfile) => (p?.balance ?? 'weaker') === 'weaker'

/** Ziellast pro Hand aus dem Profil; ohne Prozentangabe oder Profilwert bleibt der Block unverändert.
 *  Mit Angleichen (Standard) zählt für beide Hände der kleinere Referenzwert, damit die schwächere Seite aufholt. */
export function resolveBlock(b: FingerBlock, p?: FingerProfile): FingerBlock {
  if (!b.pct || !b.pctOf) return b
  const v = refVals(p, refKey(b))
  let l = refValue(v, b.pctOf, 'left')
  let r = refValue(v, b.pctOf, 'right')
  if (!l && !r) return b
  const balanced = balances(p) && !!l && !!r && l !== r
  if (balanced) l = r = Math.min(l!, r!)
  const kgL = l ? half((l * b.pct) / 100) : b.kgL
  const kgR = r ? half((r * b.pct) / 100) : b.kgR
  return { ...b, kgL, kgR, ...(balanced ? { balanced: true } : {}) }
}
export const resolveBlocks = (blocks: FingerBlock[], p?: FingerProfile) => blocks.map((b) => resolveBlock(b, p))

/** Auswertung der Test-Blöcke: MVC = bester Peak, CF = Ø der letzten 6 Wdh., W' = Impuls über CF. */
export function evaluateTests(blocks: FingerBlock[], results: FingerResult[], date = today(), sessionId?: string): FingerTest[] {
  const out: FingerTest[] = []
  blocks.forEach((b, bi) => {
    if (!b.test) return
    const key = refKey(b)
    const ref = key === 'default' ? undefined : key
    for (const hand of ['left', 'right'] as const) {
      const reps = results
        .filter((r) => r.block === bi && (r.hand === hand || (r.hand === 'both' && b.hand === hand)))
        .sort((a, c) => a.set - c.set || a.rep - c.rep)
      if (!reps.length) continue
      if (b.test === 'mvc') {
        out.push({ date, kind: 'mvc', hand, kg: Math.max(...reps.map((r) => r.peakKg)), sessionId, ref })
      } else {
        if (reps.length < 12) continue // zu kurz für eine sinnvolle CF
        const last = reps.slice(-6)
        const cf = last.reduce((a, r) => a + r.avgKg, 0) / last.length
        const w = reps.reduce((a, r) => a + Math.max(0, r.avgKg - cf) * b.hangSec, 0) // volle Zugzeit, damit Tests vergleichbar bleiben
        out.push({ date, kind: 'cf', hand, kg: Math.round(cf * 10) / 10, wPrime: Math.round(w), sessionId, ref })
      }
    }
  })
  return out
}

/** Testergebnisse ins Profil übernehmen (neuester Wert gilt) und im Verlauf ablegen. */
export function applyTests(p: FingerProfile | undefined, tests: FingerTest[], edgeMm?: number): FingerProfile {
  const next: FingerProfile = { ...(p ?? {}), refs: { ...(p?.refs ?? {}) } }
  for (const t of tests) {
    const L = t.hand === 'left'
    const tgt: FingerRef = t.ref ? (next.refs![t.ref] = { ...(next.refs![t.ref] ?? {}) }) : next
    if (t.kind === 'mvc') tgt[L ? 'mvcL' : 'mvcR'] = t.kg
    else {
      tgt[L ? 'cfL' : 'cfR'] = t.kg
      tgt[L ? 'wL' : 'wR'] = t.wPrime
    }
    if (t.ref) tgt.updated = t.date
  }
  if (!tests.some((t) => !t.ref)) {
    // nur andere Griffe getestet: Standard-Datum und Leiste nicht anfassen
    next.history = [...(next.history ?? []).filter((h) => !tests[0]?.sessionId || h.sessionId !== tests[0].sessionId), ...tests].sort((a, b) => a.date.localeCompare(b.date))
    return next
  }
  const sid = tests[0]?.sessionId
  const hist = (next.history ?? []).filter((h) => !sid || h.sessionId !== sid)
  next.history = [...hist, ...tests].sort((a, b) => a.date.localeCompare(b.date))
  next.updated = tests[0]?.date ?? today()
  if (edgeMm) next.edgeMm = edgeMm
  return next
}
