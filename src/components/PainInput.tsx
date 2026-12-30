// Schmerzabfrage 0–10 für Finger, Ellbogen und Knie (Abschluss einer Einheit, Nachfrage auf "Heute").
import { isLegPart, KNEE_HINT, KNEE_HINT_DURING, loadsPart, painLabel, REACTION_LABEL } from '../lib/injuries'
import { Hint } from './Hint'
import { isLegStrength } from '../lib/recovery'
import { limitsOf } from '../lib/readiness'
import { useStore } from '../lib/store'
import type { BodyPart, Pain, Session } from '../lib/types'

export const PAIN_LABEL: Record<PainKey, string> = {
  finger: 'Finger',
  elbow: 'Ellbogen',
  knee: `${painLabel('knee')}, ${REACTION_LABEL.during}`,
  knee1h: `${painLabel('knee')}, ${REACTION_LABEL.h1}`,
  kneeNext: `${painLabel('knee')}, ${REACTION_LABEL.next}`,
}

/** Nur die einfachen Felder, ohne weitere Stellen. */
export type PainKey = Exclude<keyof Pain, 'parts' | 'start'>
export const loadsKnee = (s: Pick<Session, 'type' | 'id' | 'title' | 'exercises' | 'durationMin' | 'part'>) => loadsPart('knee', s) || isLegStrength(s)

/** Welche Stellen bei dieser Einheit zählen. */
export const painAreas = (s: Pick<Session, 'type' | 'id' | 'title' | 'exercises' | 'durationMin' | 'part'>): PainKey[] =>
  ['boulder', 'board', 'finger', 'campus', 'rope'].includes(s.type) ? ['finger', 'elbow'] : s.type === 'strength' ? ['elbow', 'knee'] : loadsKnee(s) ? ['knee'] : []

/** Ab hier wird die Skala hell- und dunkelrot: dieselben Grenzen wie auf «Heute». */
const tone = (n: number, easy: number, stop: number) => (n >= stop ? 'bad' : n >= easy ? 'mid' : 'low')

export function PainScale({ part = 'finger', label, hint, value, onChange }: { part?: BodyPart; label: string; hint?: string; value?: number; onChange: (v: number | undefined) => void }) {
  const { config } = useStore()
  const lim = limitsOf(config)
  const [easy, stop] = isLegPart(part) ? [lim.kneeNoRun, lim.kneeStop] : [lim.fingerEasy, lim.fingerStop]
  return (
    <div className="pain">
      <div className="trk-label">
        {label} <span>1 = kaum spürbar, 10 = maximal</span>
      </div>
      {hint && <Hint id="knie" text={hint} />}
      <div className="pain-grid" role="group" aria-label={label}>
        <button type="button" aria-pressed={value === 0} className={`none ${value === 0 ? 'on' : ''}`} onClick={() => onChange(value === 0 ? undefined : 0)}>
          Keine Schmerzen
        </button>
        {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
          <button key={n} type="button" aria-pressed={value === n} className={`${tone(n, easy, stop)} ${value === n ? 'on' : ''}`} onClick={() => onChange(value === n ? undefined : n)}>
            {n}
          </button>
        ))}
      </div>
    </div>
  )
}

export function PainInput({ areas, value, onChange }: { areas: PainKey[]; value: Pain; onChange: (p: Pain) => void }) {
  const firstKnee = areas.find((a) => a.startsWith('knee'))
  return (
    <>
      {areas.map((a) => (
        <PainScale key={a} part={a.startsWith('knee') ? 'knee' : a === 'elbow' ? 'elbow' : 'finger'} label={`Schmerz ${PAIN_LABEL[a]}`} hint={a === firstKnee ? (a === 'knee' ? KNEE_HINT_DURING : KNEE_HINT) : undefined} value={value[a]} onChange={(v) => onChange(withPain(value, a, v))} />
      ))}
    </>
  )
}

const withPain = (p: Pain, a: PainKey, v: number | undefined): Pain => {
  const next = { ...p }
  if (v === undefined) delete next[a]
  else next[a] = v
  return next
}

/** Nur speichern, wenn etwas angegeben ist. */
export const painOrNone = (p: Pain) => (Object.keys(p).some((k) => k !== 'start') ? { pain: p } : {})
