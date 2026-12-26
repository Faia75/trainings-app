import { useMemo, useState } from 'react'
import { shortDate } from '../lib/dates'
import { exerciseHistory, setsText } from '../lib/exerciseLog'
import { go } from '../lib/router'
import type { Session } from '../lib/types'
import { DateLines } from './Charts'

/** Verlauf einer Übung: Gewicht bzw. Wiederholungen je Einheit, mit Schmerzangabe. */
export function ExerciseProgress({ sessions, title }: { sessions: Session[]; title: string }) {
  const list = useMemo(() => exerciseHistory(sessions), [sessions])
  const [sel, setSel] = useState('')
  const [all, setAll] = useState(false)
  const h = list.find((x) => x.key === sel) ?? list[0]
  if (!h) return null
  const days = [...h.days].reverse()
  const pain = (s: Session) => {
    const p = s.pain
    const v = [p?.knee, p?.knee1h, p?.kneeNext, p?.elbow].filter((x): x is number => x !== undefined)
    return v.length ? `Schmerz ${Math.max(...v)}/10` : ''
  }
  return (
    <section>
      <h3>{title}</h3>
      {list.length > 1 && (
        <select aria-label="Übung" value={h.key} onChange={(e) => setSel(e.target.value)}>
          {list.map((x) => (
            <option key={x.key} value={x.key}>
              {x.name}
            </option>
          ))}
        </select>
      )}
      <DateLines
        series={[{ key: h.key, label: h.weighted ? 'schwerster Satz' : h.hold ? 'Sekunden pro Einheit' : 'Wiederholungen pro Einheit', color: '#ec4899', points: h.days.map((d) => ({ date: d.date, value: h.weighted ? d.kg : d.reps })) }]}
        unit={h.weighted ? 'kg' : h.hold ? 's' : 'Wdh.'}
        digits={h.weighted ? 1 : 0}
      />
      <div className="ex-days">
        {days.slice(0, all ? 30 : 3).map((d) => (
          <button key={d.session.id} onClick={() => go(`s/${encodeURIComponent(d.session.id)}`)}>
            <span className="muted">{shortDate(d.date)}</span>
            <span>{setsText(d.sets)}</span>
            <span className="muted">{pain(d.session)}</span>
          </button>
        ))}
      </div>
      {days.length > 3 && (
        <button className="btn small" onClick={() => setAll(!all)}>
          {all ? 'Weniger zeigen' : `Alle ${days.length} zeigen`}
        </button>
      )}
      <p className="hint">Bei links und rechts zählt die schwächere Seite. Vorschläge zur Steigerung stehen in der Planung unter „Nächsten Block vorbereiten“.</p>
    </section>
  )
}
