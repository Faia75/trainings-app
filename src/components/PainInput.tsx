// Schmerzabfrage 0–10 für Finger, Ellbogen und Knie (Abschluss einer Einheit, Nachfrage auf "Heute").
import { isBlackrollOnly } from '../lib/strava'
import type { Pain, Session } from '../lib/types'

export const PAIN_LABEL: Record<keyof Pain, string> = {
  finger: 'Finger',
  elbow: 'Ellbogen',
  knee: 'Knie, während',
  knee1h: 'Knie, 1 h danach',
  kneeNext: 'Knie, nächster Morgen',
}

/** Einheiten, nach denen das Knie abgefragt wird: Knie-Kraft, Laufen, Ski, Berg. */
export const loadsKnee = (s: Pick<Session, 'type' | 'id' | 'title' | 'exercises'>) =>
  s.type === 'run' || s.type === 'skitour' || s.type === 'piste' || s.type === 'hike' || (s.type === 'rehab' && !isBlackrollOnly(s as Session))
/** Welche Stellen bei dieser Einheit zählen. */
export const painAreas = (s: Pick<Session, 'type' | 'id' | 'title' | 'exercises'>): (keyof Pain)[] =>
  ['boulder', 'board', 'finger', 'campus', 'rope'].includes(s.type) ? ['finger', 'elbow'] : s.type === 'strength' ? ['elbow', 'knee'] : loadsKnee(s) ? ['knee'] : []

const tone = (n: number) => (n <= 2 ? 'ok' : n <= 4 ? 'mid' : 'bad')

export function PainScale({ label, value, onChange }: { label: string; value?: number; onChange: (v: number | undefined) => void }) {
  return (
    <div className="pain">
      <div className="trk-label">
        {label} <span>1 = kaum spürbar, 10 = maximal</span>
      </div>
      <div className="pain-grid" role="group" aria-label={label}>
        <button type="button" aria-pressed={value === 0} className={`none ${value === 0 ? 'on ok' : ''}`} onClick={() => onChange(value === 0 ? undefined : 0)}>
          Keine Schmerzen
        </button>
        {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
          <button key={n} type="button" aria-pressed={value === n} className={value === n ? `on ${tone(n)}` : ''} onClick={() => onChange(value === n ? undefined : n)}>
            {n}
          </button>
        ))}
      </div>
    </div>
  )
}

export function PainInput({ areas, value, onChange }: { areas: (keyof Pain)[]; value: Pain; onChange: (p: Pain) => void }) {
  return (
    <>
      {areas.map((a) => (
        <PainScale key={a} label={`Schmerz ${PAIN_LABEL[a]}`} value={value[a]} onChange={(v) => onChange(withPain(value, a, v))} />
      ))}
    </>
  )
}

const withPain = (p: Pain, a: keyof Pain, v: number | undefined): Pain => {
  const next = { ...p }
  if (v === undefined) delete next[a]
  else next[a] = v
  return next
}

/** Nur speichern, wenn etwas angegeben ist. */
export const painOrNone = (p: Pain) => (Object.keys(p).length ? { pain: p } : {})
