// Muskelbild am Ende eines erledigten Trainings: was wurde trainiert, gedehnt, mobilisiert?
import { sessionMuscles } from '../lib/bodyLoad'
import type { Session } from '../lib/types'
import { LegendMap, type Region } from './BodyMap'

const MAIN = '#ef4444'
const SIDE = '#9d5563'

export function SessionMuscles({ s }: { s: Session }) {
  const m = sessionMuscles(s)
  const empty = ![m.main, m.side, m.stretch, m.mobile].some((l) => l.length)
  // Ohne Übungen lässt sich beim Krafttraining nichts zeigen. Bei Physio-Terminen und Ähnlichem fehlt nichts.
  if (empty && s.type !== 'strength' && !m.unknown.length) return null
  const fill = (r: Region) => (m.main.includes(r) ? MAIN : m.side.includes(r) ? SIDE : undefined)
  return (
    <section>
      <h3>Trainierte Muskeln</h3>
      {empty ? (
        <p className="muted">Für das Muskelbild fehlen Übungen aus der Bibliothek. Unter «Bearbeiten» kannst du sie nachtragen.</p>
      ) : (
        <>
          <LegendMap
            label="Trainierte Muskeln von vorn und hinten"
            fill={fill}
            targets={{ stretch: m.stretch, mobile: m.mobile }}
            groups={[
              { key: 'main', label: 'hauptsächlich trainiert', regions: m.main },
              { key: 'side', label: 'arbeitet mit', regions: m.side },
              { key: 'stretch', label: 'gedehnt', regions: m.stretch },
              { key: 'mobile', label: 'mobilisiert', regions: m.mobile },
            ]}
          />
          <p className="muted">
            {m.estimated ? 'Typisch für diese Sportart, nicht gemessen.' : 'Aus den erfassten Übungen.'}
            {m.unknown.length > 0 && ` Nicht im Bild: ${m.unknown.join(', ')}.`}
          </p>
        </>
      )}
    </section>
  )
}
