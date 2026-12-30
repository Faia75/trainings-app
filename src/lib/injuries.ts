// Verletzungen & Reha: Stelle, Übungen nach Wochentag, eigene Fragen und wie die Stelle auf Belastung reagiert.
import { typeInfo } from './categories'
import { addDays, fmtDuration, fmtSec, fromISO, shortDate } from './dates'
import { exKey } from './exerciseLog'
import { exDef } from './exercises'
import { originalDay } from './plan'
import type { DayCheck } from './readiness'
import { isBlackrollOnly } from './strava'
import type { AppConfig, BodyPart, Exercise, Injury, InjuryQuestion, Pain, Reaction, ReadinessLimits, RehabExercise, Session, SessionType } from './types'

export type Checks = Record<string, DayCheck>

export const PARTS: { key: BodyPart; label: string; leg?: boolean }[] = [
  { key: 'finger', label: 'Finger' },
  { key: 'wrist', label: 'Handgelenk' },
  { key: 'elbow', label: 'Ellbogen' },
  { key: 'shoulder', label: 'Schulter' },
  { key: 'back', label: 'Rücken' },
  { key: 'hip', label: 'Hüfte', leg: true },
  { key: 'knee', label: 'Knie', leg: true },
  { key: 'ankle', label: 'Fuss', leg: true },
  { key: 'other', label: 'Andere Stelle' },
]
export const partLabel = (p: BodyPart) => PARTS.find((x) => x.key === p)!.label
/** Beim Knie ist immer der Schmerz unter Belastung gefragt, nicht in Ruhe. Auch die Angaben vor dem 25.12.2026 sind so gemeint. */
export const KNEE_HINT = 'Beim Treppenlaufen oder wenn du einbeinig leicht in die Knie gehst (Anfang Pistol Squat). Nicht in Ruhe.'
/** Bei der Frage nach der Einheit selbst zählt auch der Schmerz beim Sport. */
export const KNEE_HINT_DURING = 'Beim Sport selbst, beim Treppenlaufen oder wenn du einbeinig leicht in die Knie gehst (Anfang Pistol Squat). Nicht in Ruhe.'
export const painLabel = (p: BodyPart) => (p === 'knee' ? 'Knie bei Belastung' : partLabel(p))
export const isLegPart = (p: BodyPart) => !!PARTS.find((x) => x.key === p)!.leg
/** Ab diesem Schmerz gilt eine Reaktion als auffällig: gleiche Grenzen wie auf "Heute". */
export const limitFor = (p: BodyPart, lim: ReadinessLimits) => (isLegPart(p) ? lim.kneeNoRun : lim.fingerEasy)

export const activeInjuries = (c: AppConfig): Injury[] => (c.injuries ?? []).filter((i) => !i.healed)
/** Stellen, nach denen die App fragt. Das Knie gehört dazu, bis eine Knieverletzung als verheilt gilt. */
export function trackedParts(c: AppConfig): BodyPart[] {
  const on = activeInjuries(c).map((i) => i.part)
  const kneeHealed = !on.includes('knee') && (c.injuries ?? []).some((i) => i.part === 'knee')
  return [...new Set<BodyPart>([...(kneeHealed ? [] : (['knee'] as const)), ...on])]
}

// ---------- Schmerz während und nach einer Einheit ----------

/** Ab dieser Dauer wird auch nach Ausdauer gefragt, die das Gelenk wenig stösst (Rad, Langlauf). */
export const LONG_MIN = 60
const FEET: SessionType[] = ['run', 'skitour', 'piste', 'hike']
const HANDS: SessionType[] = ['boulder', 'board', 'finger', 'campus', 'rope']

/** Belastet diese Einheit die Stelle? */
export function loadsPart(part: BodyPart, s: Pick<Session, 'type' | 'durationMin'>): boolean {
  const long = (s.durationMin ?? 0) >= LONG_MIN
  const t = s.type
  const legs = FEET.includes(t) || (long && t === 'xcski')
  if (part === 'ankle') return legs
  if (part === 'knee' || part === 'hip') return legs || (long && t === 'ride')
  if (part === 'finger') return HANDS.includes(t)
  if (part === 'wrist' || part === 'elbow') return HANDS.includes(t) || t === 'strength'
  if (part === 'shoulder') return HANDS.includes(t) || t === 'strength' || (long && t === 'xcski')
  return HANDS.includes(t) || t === 'strength' || legs || (long && t === 'ride')
}

export const REACTION_LABEL: Record<keyof Reaction, string> = { during: 'während', h1: '1 h danach', next: 'nächster Morgen' }

/** Schmerz an einer Stelle. Finger, Ellbogen und Knie haben ihre eigenen, älteren Felder. */
export function reactionOf(p: Pain | undefined, part: BodyPart): Reaction {
  if (part === 'knee') return { during: p?.knee, h1: p?.knee1h, next: p?.kneeNext }
  const r = p?.parts?.[part] ?? {}
  return part === 'finger' || part === 'elbow' ? { ...r, during: p?.[part] ?? r.during } : r
}
export function withReaction(p: Pain | undefined, part: BodyPart, r: Reaction): Pain {
  const set = Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined)) as Reaction
  if (part === 'knee') return { ...p, ...(set.during !== undefined && { knee: set.during }), ...(set.h1 !== undefined && { knee1h: set.h1 }), ...(set.next !== undefined && { kneeNext: set.next }) }
  const { during, ...after } = set
  const own = part === 'finger' || part === 'elbow'
  const rest = own ? after : set
  return {
    ...p,
    ...(own && during !== undefined ? { [part]: during } : {}),
    ...(Object.keys(rest).length ? { parts: { ...p?.parts, [part]: { ...p?.parts?.[part], ...rest } } } : {}),
  }
}

const nums = (l: (number | undefined)[]) => l.filter((v): v is number => v !== undefined)
/** Höchster Schmerz während und nach einer Einheit. Fehlt der Morgen danach, gilt der Tages-Check vom Folgetag. */
export function painAfter(s: Session, part: BodyPart, checks: Checks = {}): number | undefined {
  const r = reactionOf(s.pain, part)
  const v = nums([r.during, r.h1, r.next ?? checks[addDays(s.date, 1)]?.[part]])
  return v.length ? Math.max(...v) : undefined
}

export interface LoadRow {
  type: SessionType
  n: number
  worst: number
  calmMax?: number // längste Einheit ohne Reaktion, Minuten
  reactMin?: number // kürzeste Einheit mit Reaktion, Minuten
  last?: { s: Session; pain: number } // letzte Einheit mit Reaktion
}

/** Je Sportart: bis zu welcher Dauer die Stelle ruhig blieb und ab wann sie reagierte (Schmerz ab `limit`). */
export function loadRows(sessions: Session[], checks: Checks, part: BodyPart, limit: number, from: string): LoadRow[] {
  const out = new Map<SessionType, LoadRow>()
  const list = sessions
    .filter((s) => s.status === 'done' && s.durationMin && s.date >= from && loadsPart(part, { type: s.type, durationMin: Infinity }))
    .sort((a, b) => a.date.localeCompare(b.date))
  for (const s of list) {
    const pain = painAfter(s, part, checks)
    if (pain === undefined) continue
    const r = out.get(s.type) ?? { type: s.type, n: 0, worst: 0 }
    r.n++
    r.worst = Math.max(r.worst, pain)
    if (pain >= limit) {
      r.reactMin = Math.min(r.reactMin ?? Infinity, s.durationMin!)
      r.last = { s, pain }
    } else r.calmMax = Math.max(r.calmMax ?? 0, s.durationMin!)
    out.set(s.type, r)
  }
  return [...out.values()].sort((a, b) => b.n - a.n)
}

/** Hinweis für eine geplante Einheit, wenn die Stelle im gleichen Sport in den letzten acht Wochen ab dieser Dauer reagiert hat. */
export function loadHint(s: Session, all: Session[], checks: Checks, part: BodyPart, limit: number): { text: string; why: string } | undefined {
  if (!s.durationMin || !loadsPart(part, { type: s.type, durationMin: Infinity })) return undefined
  const r = loadRows(all, checks, part, limit, addDays(s.date, -56)).find((x) => x.type === s.type)
  if (!r?.last || r.reactMin === undefined || s.durationMin < r.reactMin) return undefined
  return {
    text: `Besser unter ${fmtDuration(r.reactMin)} bleiben`,
    why: `${partLabel(part)} ${r.last.pain}/10 nach ${fmtDuration(r.last.s.durationMin)} ${typeInfo(s.type).label} am ${shortDate(r.last.s.date)}`,
  }
}

// ---------- Übungen ----------

/** Wochentag 0 = Montag bis 6 = Sonntag. */
export const weekday = (iso: string) => (fromISO(iso).getDay() + 6) % 7

const secText = (s: number) => (s >= 60 && s % 60 === 0 ? `${s / 60} min` : fmtSec(s))
export const rehabText = (e: RehabExercise): string =>
  [e.sets && e.reps ? `${e.sets} × ${e.reps}` : e.reps ? `${e.reps} Wdh.` : e.sets && e.sec ? `${e.sets} × ${secText(e.sec)}` : e.sec ? secText(e.sec) : e.sets ? `${e.sets} Sätze` : '', e.kg ? `${e.kg} kg` : '', e.each ? 'je Seite' : '']
    .filter(Boolean)
    .join(', ')

/** Als Übungen einer Einheit: je Seite wird daraus links und rechts. */
export function toExercises(list: RehabExercise[]): Exercise[] {
  return list.flatMap((e) => {
    const x: Exercise = {
      name: e.name,
      ...(e.code ? { code: e.code, ...(exDef(e.code) ? { stravaType: exDef(e.code)!.strava } : {}) } : {}),
      ...(e.sets ? { sets: e.sets } : {}),
      ...(e.reps ? { reps: e.reps } : {}),
      ...(e.sec ? { durationSec: e.sec } : {}),
      ...(e.kg ? { load: `${e.kg} kg` } : {}),
      ...(e.note || (e.sec && e.sets) ? { notes: [e.sec && e.sets ? `${secText(e.sec)} halten` : '', e.note].filter(Boolean).join('. ') } : {}),
    }
    return e.each ? [{ ...x, name: `${e.name} links` }, { ...x, name: `${e.name} rechts` }] : [x]
  })
}
const keyOf = (e: RehabExercise) => exKey({ name: e.name, code: e.code })

/**
 * Heute noch offene Übungen: am richtigen Wochentag und nicht schon in einer anderen Einheit von heute enthalten.
 * Was auf einen anderen Tag verschoben oder heute auf Vorschlag ausgelassen wurde, erscheint nicht nochmals.
 */
export function dueExercises(i: Injury, sessions: Session[], day: string): RehabExercise[] {
  const here = (s: Session) =>
    s.date === day ? s.status !== 'skipped' || (!!s.adjusted && belongsTo(i, s)) : s.status !== 'skipped' && originalDay(s) === day && belongsTo(i, s)
  const have = new Set(sessions.filter(here).flatMap((s) => (s.exercises ?? []).filter((e) => s.status !== 'done' || e.done !== false).map(exKey)))
  return i.exercises.filter((e) => e.days.includes(weekday(day)) && !have.has(keyOf(e)))
}

/** Grobe Dauer: Zeit unter Last plus eine Minute Pause pro Satz. */
export function rehabMin(list: RehabExercise[]): number {
  const sec = list.reduce((a, e) => a + (e.each ? 2 : 1) * (e.sets ?? 1) * ((e.sec ?? (e.reps ?? 10) * 4) + (e.sets ? 45 : 0)), 0)
  return Math.max(5, Math.round(sec / 300) * 5)
}

/** Einheit für die gewählten Übungen. Nur Rollen gilt als Gewohnheit, wie bisher bei der Blackroll. */
export function rehabSession(i: Injury, list: RehabExercise[], day: string, id: string, status: Session['status']): Session {
  const s: Session = {
    id,
    date: day,
    section: 'health',
    type: 'rehab',
    status,
    title: `Reha ${i.name}`,
    durationMin: rehabMin(list),
    injuryId: i.id,
    part: i.part,
    source: 'app',
    exercises: toExercises(list).map((e) => (status === 'done' ? { ...e, done: true } : e)),
  }
  return onlyRolling(s) ? { ...s, habit: true } : s
}
const onlyRolling = (s: Session) => isBlackrollOnly({ ...s, title: 'Blackroll' })

/** Weitere erledigte Übungen in die Reha-Einheit von heute aufnehmen. */
export function addToSession(s: Session, more: Session): Session {
  const next: Session = { ...s, exercises: [...(s.exercises ?? []), ...(more.exercises ?? [])], durationMin: (s.durationMin ?? 0) + (more.durationMin ?? 0) }
  delete next.habit
  return onlyRolling(next) ? { ...next, habit: true } : next
}

/** Gehört diese Reha- oder Physio-Einheit zur Verletzung? Ältere Einheiten ohne Angabe gelten fürs Knie. */
export const belongsTo = (i: Injury, s: Session) => (s.type === 'rehab' || s.type === 'physio') && (s.injuryId ? s.injuryId === i.id : (s.part ?? 'knee') === i.part)

/** An wie vielen der letzten n Tage die Übung gemacht wurde, egal in welcher Einheit. */
export function doneDays(e: RehabExercise, sessions: Session[], day: string, n = 7): number {
  const from = addDays(day, 1 - n)
  const hit = sessions.filter((s) => s.status === 'done' && s.date >= from && s.date <= day && s.exercises?.some((x) => x.done !== false && exKey(x) === keyOf(e)))
  return new Set(hit.map((s) => s.date)).size
}
/** An wie vielen der letzten n Tage die Übung vorgesehen war, seit es die Verletzung gibt. */
export function plannedDays(e: RehabExercise, since: string, day: string, n: number): number {
  let c = 0
  for (let d = [addDays(day, 1 - n), since].sort()[1]; d <= day; d = addDays(d, 1)) if (e.days.includes(weekday(d))) c++
  return c
}
/** Einheiten mit Übungen dieser Verletzung, für den Verlauf. */
export function ownSessions(i: Injury, sessions: Session[]): Session[] {
  const keys = new Set(i.exercises.map(keyOf))
  return sessions.map((s) => (s.exercises ? { ...s, exercises: s.exercises.filter((e) => keys.has(exKey(e))) } : s)).filter((s) => s.exercises?.length)
}

// ---------- Fragen ----------

const EVERY_DAYS = { day: 1, week: 7, twoweeks: 14 } as const
export const EVERY_LABEL: Record<InjuryQuestion['every'], string> = { day: 'täglich', week: 'jede Woche', twoweeks: 'alle 2 Wochen' }
export const KIND_LABEL: Record<InjuryQuestion['kind'], string> = { better: 'schlechter / gleich / besser', scale: 'Schmerz 0 bis 10', yesno: 'Ja / Nein', number: 'Zahl', text: 'Text' }

/** Fragt dasselbe wie der Tages-Check («Knie bei Belastung», also Treppe): Dann zählt dessen Wert, und die Frage entfällt. */
export const inDailyCheck = (q: InjuryQuestion, part: BodyPart) => part === 'knee' && q.kind === 'scale' && /treppe/i.test(q.text)

export const answersOf = (q: InjuryQuestion, checks: Checks, part?: BodyPart): { date: string; value: number | string }[] =>
  Object.entries(checks)
    .flatMap(([date, c]) => {
      const value = c.answers?.[q.id] ?? (part && inDailyCheck(q, part) ? c.knee : undefined)
      return value === undefined ? [] : [{ date, value }]
    })
    .sort((a, b) => a.date.localeCompare(b.date))

/** Fällig, wenn im Zeitraum davor keine Antwort steht. Heute Beantwortetes bleibt sichtbar, damit es sich ändern lässt. */
export const dueQuestions = (i: Injury, checks: Checks, day: string): InjuryQuestion[] => {
  const from = (q: InjuryQuestion) => addDays(day, 1 - EVERY_DAYS[q.every])
  return i.questions.filter((q) => q.text.trim() && !inDailyCheck(q, i.part) && !answersOf(q, checks).some((a) => a.date >= from(q) && a.date < day))
}

export function answerText(q: InjuryQuestion, v: number | string): string {
  if (q.kind === 'better') return v === 1 ? 'besser' : v === -1 ? 'schlechter' : 'gleich'
  if (q.kind === 'yesno') return v === 1 ? 'Ja' : 'Nein'
  if (q.kind === 'scale') return `${v}/10`
  return `${v}${q.kind === 'number' && q.unit ? ` ${q.unit}` : ''}`
}

type Sample = Omit<InjuryQuestion, 'id'>
const week = (text: string, kind: Sample['kind'], unit?: string): Sample => ({ text, kind, every: 'week', ...(unit ? { unit } : {}) })
export const BASE_QUESTIONS: Sample[] = [week('Wie ist es im Vergleich zur letzten Woche?', 'better')]
/** Alltagstests, an denen man Fortschritt merkt, je Stelle. */
export const QUESTION_IDEAS: Record<BodyPart, Sample[]> = {
  finger: [week('Wie lange ist der Finger morgens steif?', 'number', 'min'), week('Schmerz bei Druck auf das Ringband', 'scale'), week('Faust ganz schliessen möglich?', 'yesno')],
  wrist: [week('Schmerz beim Aufstützen', 'scale'), week('Liegestütz schmerzfrei?', 'yesno')],
  elbow: [week('Schmerz beim Heben einer vollen Pfanne', 'scale'), week('Schmerz bei Druck auf den Sehnenansatz', 'scale')],
  shoulder: [week('Auf der Seite schlafen schmerzfrei?', 'yesno'), week('Schmerz beim Arm über den Kopf heben', 'scale')],
  back: [week('Schmerz beim Schuhe binden', 'scale'), week('Wie lange sitzt du schmerzfrei?', 'number', 'min'), week('Ausstrahlung ins Bein?', 'yesno')],
  hip: [week('Einbeinstand 30 s schmerzfrei?', 'yesno'), week('Schmerz beim Aufstehen nach langem Sitzen', 'scale')],
  knee: [week('Schmerz beim Treppe hinuntergehen', 'scale'), week('Einbeinige Kniebeuge schmerzfrei?', 'yesno'), week('Steif nach langem Sitzen?', 'yesno'), { text: 'Schwellung heute?', kind: 'yesno', every: 'day' }],
  ankle: [week('Abstand Zehen zur Wand, Knie berührt sie', 'number', 'cm'), week('Einbeinstand mit geschlossenen Augen', 'number', 's'), week('Knickt der Fuss noch um?', 'yesno')],
  other: [week('Was geht noch nicht schmerzfrei?', 'text')],
}
/** Übungen aus der Bibliothek, die zur Stelle passen. */
export const EXERCISE_IDEAS: Record<BodyPart, string[]> = {
  finger: ['tendon-glides', 'grip-ring', 'wire-ring-roll'],
  wrist: ['reverse-wrist', 'forearm-flex', 'forearm-ext'],
  elbow: ['wrist-curl-ecc', 'hammer-rotation', 'reverse-wrist', 'forearm-ext'],
  shoulder: ['side-er', 'scap-pullup', 'ytw', 'wall-slide', 'shoulder-cars'],
  back: ['cat-cow', 'open-book', 'roller-extension', 'plank'],
  hip: ['hip-abduction', 'copenhagen', 'hip-flexor', 'figure-four'],
  knee: ['wall-sit', 'step-down', 'hip-abduction', 'reverse-nordic'],
  ankle: ['ankle-band-mob', 'knee-to-wall', 'calf-raise', 'tib-raise', 'calf'],
  other: [],
}
/** Übung mit den Standardwerten der Bibliothek. */
export function fromLibrary(id: string): Pick<RehabExercise, 'name' | 'code' | 'sets' | 'reps' | 'sec' | 'each'> | undefined {
  const d = exDef(id)
  return d && { name: d.name, code: d.id, sets: d.sets, reps: d.reps, sec: d.reps ? undefined : d.sec, each: d.perSide }
}
