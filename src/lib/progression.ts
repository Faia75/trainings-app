// Steigerung für den nächsten Block, pro Übung aus den letzten zwei Einheiten gerechnet.
import { shortDate } from './dates'
import { refKey } from './fingerProfile'
import { isWarmup } from './fingerSteps'
import { isOpenGrip, repHit } from './hold'
import type { FingerBlock, FingerProfile, Session } from './types'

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

type Verdict = 'hit' | 'missed' | 'pain' | 'unclean' | 'unrated'

/** Anteil der Züge, der im Ziel liegen muss. Beim offenen Griff zählt jeder Zug. */
const HIT_SHARE = 0.9

/** Wurde ein Block im Ziel und sauber gemacht? undefined = keine Messwerte. */
export function judge(s: Session, bi: number): Verdict | undefined {
  const b = s.finger!.blocks[bi]
  if ((s.pain?.finger ?? 0) >= 2) return 'pain'
  const res = (s.finger!.results ?? []).filter((r) => r.block === bi)
  const perRep = b.hand === 'each' || b.hand === 'eachSet' ? 2 : 1
  const expected = b.sets * b.reps * perRep
  if (res.length) {
    const hits = res.map((r) => repHit(r, b))
    // Kein Ziel in kg oder alte Einheit ohne Kurve: lässt sich nicht beurteilen
    if (hits.includes(undefined)) return undefined
    if (hits.filter(Boolean).length < expected * (isOpenGrip(b) ? 1 : HIT_SHARE)) return 'missed'
  } else {
    const p = s.finger!.progress
    if (!p) return undefined
    if (p.done < p.total) return 'missed'
  }
  if (s.quality === undefined) return 'unrated'
  return s.quality < 4 ? 'unclean' : 'hit'
}

const WHY: Record<Verdict, string> = {
  hit: 'letzte zwei Einheiten im Ziel und sauber',
  missed: 'Ziel zuletzt nicht ganz erreicht',
  pain: 'Finger hat sich gemeldet',
  unclean: 'Ausführung zuletzt unsauber',
  unrated: 'Ausführung zuletzt nicht bewertet',
}

/** Obergrenze der Ziellast in %: mehr bringt kaum zusätzlichen Reiz, aber deutlich mehr Risiko für die Finger. */
export function pctCap(b: Pick<FingerBlock, 'grip' | 'pctOf' | 'hangSec' | 'restSec'>): number {
  if (b.pctOf === 'cf') return 110
  if (isOpenGrip(b)) return 60
  if (b.restSec <= b.hangSec) return 70 // Repeaters: kaum Pause zwischen den Zügen
  return b.hangSec <= 5 ? 95 : b.hangSec <= 10 ? 90 : 80
}

/** Neuer oder noch geplanter Test für diese Übung: dann ändern sich die Kilos schon über den Referenzwert. */
function retest(b: FingerBlock, planned: Session[], finger?: FingerProfile): string | undefined {
  if (!b.pct) return undefined
  const kind = b.pctOf ?? 'mvc'
  const key = refKey(b)
  const own = planned.filter((s) => s.finger?.blocks.some((x) => blockKey(x) === blockKey(b)))
  const first = own.reduce((a, s) => (!a || s.date < a ? s.date : a), '')
  const done = (finger?.history ?? []).filter((t) => t.kind === kind && (t.ref ?? 'default') === key && t.date > first).at(-1)
  if (done) return `neuer Test am ${shortDate(done.date)}: Die Kilos folgen dem Testwert, der Prozentwert bleibt`
  const open = planned.find((s) => s.status === 'planned' && s.date > first && s.finger?.blocks.some((x) => x.test === kind && refKey(x) === key))
  return open && `Test am ${shortDate(open.date)} steht noch aus: Er bestimmt die neuen Kilos`
}

const loadText = (b: FingerBlock, f = 1) => {
  const r = (v: number) => Math.round(v * f * 2) / 2
  if (b.pct) return `${Math.round(b.pct * f * 10) / 10} % ${b.pctOf === 'cf' ? 'CF' : 'MVC'}`
  if (b.addedKg !== undefined) return `${b.addedKg + (f > 1 ? 2.5 : f < 1 ? -2.5 : 0)} kg Zusatz`
  if (b.kgL !== undefined || b.kgR !== undefined) return `L ${b.kgL !== undefined ? r(b.kgL) : '–'} / R ${b.kgR !== undefined ? r(b.kgR) : '–'} kg`
  return b.targetKg !== undefined ? `${r(b.targetKg)} kg` : ''
}

/** Vorschläge für alle steigerbaren Übungen der geplanten Einheiten. */
export function progression(planned: Session[], all: Session[], finger?: FingerProfile): Step[] {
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
    const ready = last.length === 2 && !bad
    // Pro Block nur ein Hebel: entweder ein neuer Testwert oder ein höherer Prozentwert
    const test = ready ? retest(b, planned, finger) : undefined
    const capped = b.pct !== undefined && b.pct * 1.025 > pctCap(b)
    const up = capped ? Math.max(1, pctCap(b) / b.pct!) : 1.025
    const factor = last.includes('pain') ? 0.975 : ready && !test ? up : 1
    const why = last.includes('pain')
      ? WHY.pain
      : bad
        ? WHY[bad]
        : (test ?? (ready ? (up === 1 ? `Obergrenze von ${pctCap(b)} % erreicht` : WHY.hit) : 'noch keine zwei gemessenen Einheiten'))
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
