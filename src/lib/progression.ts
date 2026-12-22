// Steigerung für den nächsten Block, pro Übung aus den letzten zwei Einheiten gerechnet.
import { isWarmup, loadFor } from './fingerSteps'
import type { FingerBlock, Session } from './types'

export interface Step {
  key: string
  name: string
  from: string
  to: string
  factor: number // z.B. 1.025
  why: string
}

export const blockKey = (b: FingerBlock) => [b.name.replace(/\s*·?\s*\d+ ?%/, ''), b.mode, b.grip, b.device ?? '', b.hold ?? b.edgeMm ?? ''].join('|')

/** Steigerbar: Arbeitsblöcke mit Ziellast, keine Tests und kein Aufwärmen. */
const adjustable = (b: FingerBlock) => !isWarmup(b) && !b.test && (b.pct !== undefined || b.addedKg !== undefined || b.kgL !== undefined || b.kgR !== undefined || b.targetKg !== undefined)
const isOpen = (b: FingerBlock) => b.grip === 'open hand'

type Verdict = 'hit' | 'missed' | 'pain' | 'unclean'

/** Wurde ein Block im Ziel und sauber gemacht? undefined = keine Messwerte. */
export function judge(s: Session, bi: number): Verdict | undefined {
  const b = s.finger!.blocks[bi]
  if ((s.pain?.finger ?? 0) >= 2) return 'pain'
  const res = (s.finger!.results ?? []).filter((r) => r.block === bi)
  const perRep = b.hand === 'each' || b.hand === 'eachSet' ? 2 : 1
  const expected = b.sets * b.reps * perRep
  if (res.length) {
    if (res.length < expected) return 'missed'
    for (const r of res) {
      const target = loadFor(b, r.hand ?? 'both')
      if (target && r.avgKg < target * 0.95) return 'missed'
      // Offener Griff: erst steigern, wenn wirklich jeder Zug die volle Zeit gehalten ist
      if (r.durationSec < b.hangSec * (isOpen(b) ? 0.97 : 0.9)) return 'missed'
    }
  } else {
    const p = s.finger!.progress
    if (!p) return undefined
    if (p.done < p.total) return 'missed'
  }
  return s.quality !== undefined && s.quality < 4 ? 'unclean' : 'hit'
}

const WHY: Record<Verdict, string> = {
  hit: 'letzte zwei Einheiten im Ziel und sauber',
  missed: 'Ziel zuletzt nicht ganz erreicht',
  pain: 'Finger hat sich gemeldet',
  unclean: 'Ausführung zuletzt unsauber',
}

const loadText = (b: FingerBlock, f = 1) => {
  const r = (v: number) => Math.round(v * f * 2) / 2
  if (b.pct) return `${Math.round(b.pct * f * 10) / 10} % ${b.pctOf === 'cf' ? 'CF' : 'MVC'}`
  if (b.addedKg !== undefined) return `${b.addedKg + (f > 1 ? 2.5 : f < 1 ? -2.5 : 0)} kg Zusatz`
  if (b.kgL !== undefined || b.kgR !== undefined) return `L ${b.kgL !== undefined ? r(b.kgL) : '–'} / R ${b.kgR !== undefined ? r(b.kgR) : '–'} kg`
  return b.targetKg !== undefined ? `${r(b.targetKg)} kg` : ''
}

/** Vorschläge für alle steigerbaren Übungen der geplanten Einheiten. */
export function progression(planned: Session[], all: Session[]): Step[] {
  const blocks = new Map<string, FingerBlock>()
  for (const b of latestLoads(planned).values()) if (adjustable(b)) blocks.set(blockKey(b), b)
  const done = all.filter((s) => s.status === 'done' && s.finger).sort((a, b) => b.date.localeCompare(a.date))
  return [...blocks].map(([key, b]) => {
    const last: Verdict[] = []
    for (const s of done) {
      const bi = s.finger!.blocks.findIndex((x) => blockKey(x) === key)
      const v = bi >= 0 ? judge(s, bi) : undefined
      if (v) last.push(v)
      if (last.length === 2) break
    }
    const bad = last.find((v) => v !== 'hit')
    const factor = last.includes('pain') ? 0.975 : last.length === 2 && !bad ? 1.025 : 1
    const why = last.includes('pain') ? WHY.pain : bad ? WHY[bad] : last.length === 2 ? WHY.hit : 'noch keine zwei gemessenen Einheiten'
    return { key, name: b.name, from: loadText(b), to: loadText(b, factor), factor, why }
  })
}

/** Steigerung auf einen Block anwenden. */
export function applyStep(b: FingerBlock, steps: Map<string, number>): FingerBlock {
  const f = adjustable(b) ? (steps.get(blockKey(b)) ?? 1) : 1
  if (f === 1) return { ...b }
  const r = (v?: number) => (v === undefined ? undefined : Math.round(v * f * 2) / 2)
  if (b.pct) return { ...b, pct: Math.round(b.pct * f * 10) / 10 }
  if (b.addedKg !== undefined) return { ...b, addedKg: b.addedKg + (f > 1 ? 2.5 : -2.5) }
  const next: FingerBlock = { ...b }
  if (b.kgL !== undefined) next.kgL = r(b.kgL)
  if (b.kgR !== undefined) next.kgR = r(b.kgR)
  if (b.targetKg !== undefined) next.targetKg = r(b.targetKg)
  return next
}

const loadKeys = ['pct', 'addedKg', 'kgL', 'kgR', 'targetKg'] as const

/**
 * Letzter Stand je Übung innerhalb eines Blocks. Wurde eine Last unterwegs gesenkt (z.B. weil sie nicht machbar war),
 * darf der nächste Block nicht wieder mit dem alten, höheren Wert beginnen.
 */
export function latestLoads(sessions: Session[]): Map<string, FingerBlock> {
  const out = new Map<string, FingerBlock>()
  for (const s of [...sessions].sort((a, b) => a.date.localeCompare(b.date))) {
    const own = new Map<string, FingerBlock>() // mehrere Stufen in einer Einheit: die schwerste zählt
    for (const b of s.finger?.blocks ?? []) {
      const k = blockKey(b)
      const o = own.get(k)
      if (!b.test && (!o || (b.pct ?? 0) >= (o.pct ?? 0))) own.set(k, b)
    }
    own.forEach((b, k) => out.set(k, b))
  }
  return out
}

/** Block höchstens so schwer wie sein letzter Stand. */
export function capLoad(b: FingerBlock, latest: Map<string, FingerBlock>): FingerBlock {
  const l = latest.get(blockKey(b))
  if (!l || b.test) return b
  // Mit Prozenten zählen nur die Prozente: die kg werden beim Start neu gerechnet
  const keys = b.pct !== undefined && l.pct !== undefined ? (['pct'] as const) : loadKeys
  const over = keys.filter((k) => b[k] !== undefined && l[k] !== undefined && b[k]! > l[k]!)
  if (!over.length) return b
  const next: FingerBlock = { ...b, name: l.name, notes: l.notes }
  for (const k of over) next[k] = l[k]
  return next
}
