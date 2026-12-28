// Was im Plan steht, dorthin bringen, wo man es braucht: Hinweise zur Übung, Takt, Last, Kurzfassung.
import { routineSec, type TimedRoutine } from './exercises'
import { routineFromSession } from './routine'
import type { Beat, Exercise, Session } from './types'

const words = (t: string) => t.toLowerCase().split(/[^\p{L}]+/u).filter((w) => w.length >= 3)
const baseName = (n: string) => n.replace(/[\s,(]*(links|rechts)\)?$/i, '').trim()

/** Zeilen wie «Wand-Frosch: Rücken am Boden …» gehören zur Übung, der Rest gilt für die ganze Einheit. */
export function splitNotes(notes: string | undefined, exercises: Pick<Exercise, 'name'>[]): { general: string; per: (string | undefined)[] } {
  const per: (string | undefined)[] = exercises.map(() => undefined)
  const general: string[] = []
  for (const line of (notes ?? '').split('\n')) {
    const m = /^([^:.]{3,60}):\s*(.+)$/.exec(line)
    const label = m ? words(m[1]) : []
    let hits = label.length ? exercises.flatMap((e, i) => (label.every((w) => words(e.name).includes(w)) ? [i] : [])) : []
    // «Brustwirbelsäule» passt auf zwei Übungen: dann entscheidet, was sonst noch im Text steht
    if (new Set(hits.map((i) => baseName(exercises[i].name))).size > 1) {
      const text = words(m![2])
      const score = (i: number) => words(baseName(exercises[i].name)).filter((w) => w.length >= 5 && text.includes(w)).length
      const best = Math.max(...hits.map(score))
      if (best) hits = hits.filter((i) => score(i) === best)
    }
    if (hits.length) for (const i of hits) per[i] = [per[i], m![2]].filter(Boolean).join('\n')
    else general.push(line)
  }
  return { general: general.join('\n').trim(), per }
}

/** Takt aus dem Text: «10 s Knie gegen die Hände drücken, 20 s tiefer sinken lassen, wiederholen.» */
export function rhythmOf(text?: string): Beat[] | undefined {
  for (const sentence of (text ?? '').split(/\.\s|\n|\.$/)) {
    if (!/wiederholen/i.test(sentence)) continue
    const beats = [...sentence.matchAll(/(\d+)\s*s\s+([^,;]+)/g)].map((m): Beat => ({ sec: Number(m[1]), text: m[2].trim() })).filter((b) => b.sec > 0)
    if (beats.length >= 2) return beats
  }
  return undefined
}

/** Für die grosse Anzeige und die Stimme: nur das Tätigkeitswort («drücken», «sinken lassen»). */
export function beatShort(b: Beat): string {
  const w = b.text.split(/\s+/)
  return w.slice(/^(lassen|halten)$/i.test(w[w.length - 1]) ? -2 : -1).join(' ')
}

/** Welcher Schlag läuft nach so vielen Sekunden, und wie lange noch? */
export function beatAt(rhythm: Beat[], elapsed: number): { i: number; n: number; left: number } {
  const total = rhythm.reduce((a, b) => a + b.sec, 0)
  const round = Math.floor(elapsed / total)
  let t = elapsed - round * total
  let i = 0
  while (i < rhythm.length - 1 && t >= rhythm[i].sec) t -= rhythm[i++].sec
  return { i, n: round * rhythm.length + i, left: rhythm[i].sec - t }
}

/** «40–50 kg, RPE 6–7» → 40 bis 50. Eine einzelne Zahl gibt lo = hi. */
export function loadRange(load?: string): { lo: number; hi: number } | undefined {
  const num = (s: string) => Number(s.replace(',', '.'))
  const r = /([+-]?\d+(?:[.,]\d+)?)\s*(?:kg)?\s*(?:–|-|bis)\s*(\d+(?:[.,]\d+)?)\s*kg/i.exec(load ?? '')
  if (r) return { lo: num(r[1]), hi: num(r[2]) }
  const m = /([+-]?\d+(?:[.,]\d+)?)\s*kg/i.exec(load ?? '')
  return m ? { lo: num(m[1]), hi: num(m[1]) } : undefined
}

// ---------- Kurzfassung ----------

/** Der Satz «Kurz: …» aus den Plannotizen. */
export const shortLine = (s: Session) => /^Kurz:\s*(.+)$/m.exec(s.notes ?? '')?.[1]
/** Plannotizen ohne den Satz zur Kurzfassung. */
export const withoutShort = (notes?: string) => (notes ?? '').replace(/^Kurz:.*$\n?/m, '').trim()

/**
 * Kurzfassung einer geplanten Einheit: die geplante, sonst je Übung ein Satz.
 * Beschreibt der Plan eine andere Kurzfassung nur in Worten, rät die App nicht und gibt undefined.
 */
export function shortOf(s: Session): Session | undefined {
  const { short, ...rest } = s
  if (short?.exercises.length) return { ...rest, exercises: short.exercises, durationMin: short.durationMin ?? s.durationMin, shortened: true }
  const text = shortLine(s)
  if (text && !/je Übung (nur )?(1|ein) Satz/i.test(text)) return undefined
  const ex = s.exercises ?? []
  const count = (l: Exercise[]) => l.reduce((a, e) => a + (e.setsDetail?.length ?? e.sets ?? 1), 0)
  if (!ex.length || s.type === 'campus' || s.finger || count(ex) === ex.length) return undefined
  const exercises = ex.map((e) => ({ ...e, sets: 1, ...(e.setsDetail ? { setsDetail: e.setsDetail.slice(0, 1) } : {}) }))
  const next: Session = { ...rest, exercises, shortened: true }
  const timed = exercises.every((e) => e.durationSec && !e.reps)
  const min = timed ? routineMin(routineFromSession(next)) : s.durationMin && Math.max(5, Math.round((s.durationMin * ex.length) / count(ex)))
  return min ? { ...next, durationMin: min } : next
}

/** Dauer einer Timer-Einheit in Minuten, wie der Timer sie rechnet. */
export const routineMin = (r: TimedRoutine) => Math.max(1, Math.round(routineSec(r) / 60))
