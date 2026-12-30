// Tages-Check und feste Regeln für den Vorschlag auf der Seite "Heute".
// Die strengste zutreffende Regel gilt. Die Grenzen sind Startwerte und in den Einstellungen änderbar.
import { addDays } from './dates'
import { blocksMin, isWarmup } from './fingerSteps'
import { limitFor, loadHint, trackedParts } from './injuries'
import { hardFinger, hardLegs, isLegStrength, isTest } from './recovery'
import { isBlackrollOnly } from './strava'
import type { FingerSpot, KneeSpot } from './pain'
import type { WeekReview } from './weekReview'
import type { AppConfig, HangRoutine, Intensity, ReadinessLimits, Session } from './types'

export interface DayCheck {
  sleep?: 1 | 2 | 3 // 1 gut, 2 mittel, 3 schlecht
  tired?: 1 | 2 | 3 // 1 frisch, 2 etwas müde, 3 sehr müde
  tiredAt?: string // Uhrzeit der Angabe zur Müdigkeit, HH:MM
  finger?: number // Schmerz 0–10
  sharp?: boolean // stechender Schmerz im Finger
  knee?: number // Schmerz bei Belastung 0–10 (Treppe, Anfang Pistol Squat), nicht in Ruhe
  swollen?: boolean // Knie geschwollen
  // Nur bei Bedarf (Feld "Sonst etwas?"), Schmerz 0–10
  elbow?: number
  shoulder?: number
  back?: number
  wrist?: number
  hip?: number
  ankle?: number
  other?: number
  fingerSpot?: FingerSpot // wo am Finger
  kneeSpot?: KneeSpot // welches Knie und wo
  week?: WeekReview // Wochenrückblick, steht beim Sonntag
  answers?: Record<string, number | string> // Antworten auf eigene Fragen, Schlüssel = id der Frage
  // Von Hand eingetragen, falls die Uhr nichts liefert
  sleepMin?: number
  restHr?: number
  hrv?: number
  keep?: string[] // Einheiten, die trotz Vorschlag wie geplant bleiben
}
export const checkFile = (date: string) => `checkins/${date.slice(0, 4)}.json`

export const DEFAULT_LIMITS: ReadinessLimits = { fingerEasy: 2, fingerStop: 4, kneeNoRun: 3, kneeStop: 5, exercise: 3 }
export const limitsOf = (c: AppConfig): ReadinessLimits => ({ ...DEFAULT_LIMITS, ...c.readiness })

export type Action = 'easyFinger' | 'fewer' | 'lighterLegs' | 'postpone' | 'skip'
export interface Advice {
  action?: Action // ohne = nur Hinweis
  text: string // Vorschlag
  why: string // Grund
}

const RANK: Action[] = ['fewer', 'lighterLegs', 'easyFinger', 'postpone', 'skip']
const FEET = new Set(['run', 'hike', 'skitour', 'piste'])
const CLIMB = new Set(['boulder', 'rope', 'board', 'campus', 'finger'])
/** Annahme, wenn bei der Einheit keine Intensität eingetragen ist. */
const USUAL: Partial<Record<Session['type'], Intensity>> = { board: 'hard', campus: 'hard', finger: 'hard', boulder: 'moderate', rope: 'moderate', strength: 'moderate' }
export const intensityOf = (s: Session): Intensity | undefined => s.intensity ?? USUAL[s.type]

const PARTS = [
  { key: 'elbow', label: 'Ellbogen' },
  { key: 'shoulder', label: 'Schulter' },
  { key: 'wrist', label: 'Handgelenk' },
  { key: 'back', label: 'Rücken' },
] as const
const LEGS = [
  { key: 'knee', label: 'Knie' },
  { key: 'hip', label: 'Hüfte' },
  { key: 'ankle', label: 'Fuss' },
] as const

/** Ellbogen, Schulter, Handgelenk und Rücken: gleiche Grenzen wie bei den Fingern. */
function upperBody(s: Session, check: DayCheck, lim: ReadinessLimits): Advice[] {
  const out: Advice[] = []
  for (const { key, label } of PARTS) {
    const v = check[key] ?? 0
    if (v < lim.fingerEasy) continue
    const why = `${label} ${v}/10`
    const stop = v >= lim.fingerStop
    if (key === 'back') {
      if (s.type === 'strength' || CLIMB.has(s.type)) {
        if (stop && s.type !== 'finger') out.push({ action: 'skip', text: s.type === 'strength' ? 'Heute kein Krafttraining' : 'Heute nicht klettern', why })
        else out.push({ text: 'Nichts Schweres heben, Sprünge und harte Züge weglassen', why })
      } else if (stop && s.section === 'endurance') out.push({ text: 'Kurz und locker, bei Ausstrahlung ins Bein abbrechen', why })
      continue
    }
    if (CLIMB.has(s.type)) {
      if (stop) out.push({ action: 'skip', text: s.type === 'finger' ? 'Heute kein Fingertraining' : 'Heute nicht klettern', why })
      else if (s.type === 'campus' || s.type === 'board') out.push({ action: 'postpone', text: 'Kein Campus und kein Limit am Board, verschieben', why })
      else if (s.type === 'finger') out.push({ action: isTest(s) ? 'postpone' : 'fewer', text: isTest(s) ? 'Test verschieben' : 'Ein Drittel weniger Sätze', why })
      else out.push({ text: 'Unter dem Limit bleiben, keine weiten Züge an gestreckten Armen', why })
    } else if (s.type === 'strength') {
      if (stop) out.push({ action: 'skip', text: 'Heute kein Zug- und Drucktraining', why })
      else out.push({ text: 'Zug- und Druckübungen nur schmerzfrei, sonst weglassen', why })
    }
  }
  return out
}

export function advise(s: Session, check: DayCheck | undefined, all: Session[], cfg: AppConfig, checks: Record<string, DayCheck> = {}): Advice | null {
  if (s.status !== 'planned' || isBlackrollOnly(s) || s.type === 'physio') return null
  const lim = limitsOf(cfg)
  const out: Advice[] = []
  const intensity = intensityOf(s)
  const hard = intensity === 'hard' || hardLegs(s, cfg) || isTest(s)
  const onFingers = s.type === 'finger' || s.type === 'campus' || s.type === 'board'
  const legs = isLegStrength(s) || s.section === 'endurance'

  if (check) {
    const f = check.finger ?? 0
    const fWhy = check.sharp ? 'Stechender Schmerz im Finger' : `Finger ${f}/10`
    if (f >= lim.fingerStop || check.sharp) {
      if (onFingers) out.push({ action: 'skip', text: 'Heute kein Fingertraining', why: fWhy })
      else if (s.type === 'boulder' || s.type === 'rope') out.push({ action: 'skip', text: 'Heute nicht klettern', why: fWhy })
    } else if (f >= lim.fingerEasy) {
      if (s.type === 'finger' && isTest(s)) out.push({ action: 'postpone', text: 'Test verschieben', why: fWhy })
      else if (s.type === 'finger' && intensity === 'hard') out.push({ action: 'easyFinger', text: 'Statt Max nur leicht (C)', why: fWhy })
      else if (s.type === 'finger' && intensity !== 'easy') out.push({ action: 'fewer', text: 'Ein Drittel weniger Sätze', why: fWhy })
      else if (s.type === 'campus' || s.type === 'board') out.push({ action: 'postpone', text: 'Kein Campus und kein Limit am Board, verschieben', why: fWhy })
      else if (s.type === 'boulder' || s.type === 'rope') out.push({ text: 'Keine kleinen Leisten, unter dem Limit bleiben', why: fWhy })
    }
    out.push(...upperBody(s, check, lim))
    if (legs)
      for (const { key, label } of LEGS) {
        const k = check[key] ?? 0
        const swollen = key === 'knee' && check.swollen
        if (k >= lim.kneeStop || swollen)
          out.push({ action: 'skip', text: 'Beine heute pausieren und mit der Physio besprechen', why: swollen ? 'Knie geschwollen' : `${label} ${k}/10` })
        else if (k >= lim.kneeNoRun) {
          if (s.type === 'run') out.push({ action: 'skip', text: 'Heute nicht laufen, Rad oder flacher Langlauf geht eher', why: `${label} ${k}/10` })
          else if (isLegStrength(s)) out.push({ action: 'lighterLegs', text: 'Weniger Tiefe und ein Drittel weniger Sätze', why: `${label} ${k}/10` })
          else if (FEET.has(s.type)) out.push({ text: 'Kurz halten, lange Abstiege meiden', why: `${label} ${k}/10` })
        }
      }
    const poor = check.sleep === 3
    const tired = check.tired === 3
    if (poor || tired) {
      const why = [poor && 'Schlecht geschlafen', tired && 'sehr müde'].filter(Boolean).join(' und ')
      const W = why[0].toUpperCase() + why.slice(1)
      if (poor && tired && hard) out.push({ action: 'postpone', text: 'Harte Einheit verschieben', why: W })
      else if (hard || (intensity === 'moderate' && !legs) || onFingers) {
        if (intensity !== 'easy') out.push({ action: 'fewer', text: s.section === 'endurance' || s.type === 'boulder' || s.type === 'rope' ? 'Ein Drittel kürzer' : 'Ein Drittel weniger Sätze', why: W })
      }
    }
  }
  for (const part of trackedParts(cfg)) {
    const hint = loadHint(s, all, checks, part, limitFor(part, lim))
    if (hint) out.push(hint)
  }
  if (hardFinger(s)) {
    const y = addDays(s.date, -1)
    const prev = all.find((x) => x.id !== s.id && x.date === y && x.status === 'done' && hardFinger(x))
    if (prev) out.push({ text: 'Achte beim Aufwärmen auf die Finger, im Zweifel leichter', why: `Gestern harter Fingerreiz (${prev.title})` })
  }
  if (!out.length) return null
  // Strengste zuerst; Gründe der gleichen Massnahme zusammenfassen
  out.sort((a, b) => (b.action ? RANK.indexOf(b.action) : -1) - (a.action ? RANK.indexOf(a.action) : -1))
  const top = out[0]
  return { ...top, why: [...new Set(out.filter((a) => a.action === top.action).map((a) => a.why))].join(', ') }
}

const third = (n: number) => Math.max(1, Math.round((n * 2) / 3))

/** Rund ein Drittel weniger Sätze (oder Wiederholungen bei nur einem Satz); Aufwärmen bleibt. */
export function fewerSets(s: Session): Session {
  const next: Session = { ...s }
  if (s.finger?.blocks.length) {
    const blocks = s.finger.blocks.map((b) => {
      if (isWarmup(b) || b.test) return b
      if (b.sets > 1) return { ...b, sets: third(b.sets) }
      const r = third(b.reps)
      return { ...b, reps: b.hand === 'alternate' ? Math.max(2, r - (r % 2)) : r } // gleich viele Züge pro Hand
    })
    next.finger = { ...s.finger, blocks }
    next.durationMin = blocksMin(blocks)
    return next
  }
  if (s.exercises?.length)
    next.exercises = s.exercises.map((e) => ({
      ...e,
      ...(e.sets ? { sets: third(e.sets) } : {}),
      ...(e.setsDetail?.length ? { setsDetail: e.setsDetail.slice(0, third(e.setsDetail.length)) } : {}),
    }))
  if (s.durationMin) next.durationMin = Math.max(5, third(s.durationMin))
  return next
}

/** Leichte Fingerroutine aus config.json; gibt es keine, wird aus dem Hauptblock eine gerechnet. */
export function easyRoutine(cfg: AppConfig): HangRoutine {
  const own = (cfg.crimpRoutines ?? []).find((r) => /easy|leicht/i.test(`${r.id} ${r.name}`) && r.blocks.length)
  return (
    own ?? {
      id: 'easy',
      name: 'Finger leicht 40 % MVC',
      blocks: [
        { name: 'Einstieg · 25 %', mode: 'pull', grip: 'half crimp', edgeMm: 20, hand: 'alternate', hangSec: 10, restSec: 20, reps: 4, sets: 1, setRestSec: 0, pct: 25, pctOf: 'mvc' },
        { name: 'Leicht 10 s', mode: 'pull', grip: 'half crimp', edgeMm: 20, hand: 'alternate', hangSec: 10, restSec: 20, reps: 10, sets: 1, setRestSec: 0, pct: 40, pctOf: 'mvc' },
      ],
    }
  )
}

/** So weit voraus sucht die App einen Ersatztag für die Knie-Kraft. Danach kommt ohnehin die nächste. */
const LEG_AHEAD = 4

/**
 * Nächster passender Tag: kein harter Fingerreiz am Vortag, selben Tag oder Folgetag bzw. keine andere harte Einheit.
 * Knie-Kraft braucht einen Ruhetag zur nächsten und zur vorigen. Geht das nicht auf: undefined, also besser auslassen.
 */
export function nextFreeDay(s: Session, all: Session[], cfg: AppConfig): string | undefined {
  if (isLegStrength(s)) {
    const on = (d: string, f: (x: Session) => boolean) => all.some((x) => x.id !== s.id && x.date === d && x.status !== 'skipped' && f(x))
    for (let i = 1; i <= LEG_AHEAD; i++) {
      const d = addDays(s.date, i)
      if (![-1, 0, 1].some((n) => on(addDays(d, n), isLegStrength)) && ![-1, 0].some((n) => on(addDays(d, n), (x) => hardLegs(x, cfg)))) return d
    }
    return undefined
  }
  const fingers = hardFinger(s)
  const busy = (d: string) =>
    all.some((x) => x.id !== s.id && x.date === d && x.status !== 'skipped' && (fingers ? hardFinger(x) : x.intensity === 'hard' || hardLegs(x, cfg)))
  for (let i = 1; i <= 10; i++) {
    const d = addDays(s.date, i)
    if (!busy(d) && (!fingers || (!busy(addDays(d, -1)) && !busy(addDays(d, 1))))) return d
  }
  return addDays(s.date, 1)
}

/** Vorschlag anwenden: liefert die angepasste Einheit (gleiche id). */
export function applyAdvice(s: Session, a: Advice, all: Session[], cfg: AppConfig): Session {
  const adjusted = `${a.text} (${a.why})`
  switch (a.action) {
    case 'easyFinger': {
      const r = easyRoutine(cfg)
      return { ...s, title: r.name, intensity: 'easy', durationMin: blocksMin(r.blocks), finger: { ...s.finger, blocks: r.blocks.map((b) => ({ ...b })) }, adjusted }
    }
    case 'fewer':
      return { ...fewerSets(s), adjusted }
    case 'lighterLegs':
      return { ...fewerSets(s), adjusted, notes: ['Nur so tief, wie es schmerzfrei geht.', s.notes].filter(Boolean).join('\n') }
    case 'postpone': {
      const date = nextFreeDay(s, all, cfg)
      return date ? { ...s, date, adjusted } : { ...s, status: 'skipped', adjusted: `Ausgelassen, kein Tag mit genug Abstand frei (${a.why})` }
    }
    case 'skip':
      return { ...s, status: 'skipped', adjusted }
    default:
      return s
  }
}

