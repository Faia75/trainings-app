import { useEffect, useState } from 'react'
import { addDays, fmtDuration, today } from '../lib/dates'
import { useStore } from '../lib/store'
import { NEXT_LABEL, reviewDay, weekFacts, type WeekReview } from '../lib/weekReview'

/** Wochenrückblick auf «Heute», ab Sonntag 17 Uhr. Der Entscheid steht im Tages-Check vom Sonntag, wo ihn der Trainer-Chat findet. */
export function WeekCard() {
  const { sessions, checks, config, saveCheck, ensureRange } = useStore()
  const sunday = reviewDay(today(), new Date().getHours())
  useEffect(() => {
    if (sunday) void ensureRange(addDays(sunday, -13), sunday)
  }, [sunday, ensureRange])
  const [best, setBest] = useState<string>()
  const [edit, setEdit] = useState(false)
  if (!sunday) return null
  const saved = checks[sunday]?.week
  const f = weekFacts(sunday, sessions, checks, config)
  if (!f.done && !f.extra && !f.planned) return null
  if (saved && !edit)
    return (
      <button className="card check-sum" onClick={() => setEdit(true)}>
        <b>Rückblick</b>
        <span>Nächste Woche: {NEXT_LABEL[saved.next].toLowerCase()}</span>
        <span className="muted">ändern</span>
      </button>
    )
  const text = best ?? saved?.best ?? f.best ?? ''
  const decide = (next: WeekReview['next']) => {
    void saveCheck(sunday, { ...checks[sunday], week: { next, done: f.done, planned: f.planned, extra: f.extra, ...(text.trim() ? { best: text.trim() } : {}) } })
    setEdit(false)
  }
  return (
    <div className="card week-card">
      <b>Deine Woche</b>
      <ul>
        <li>
          <span>Gemacht</span>
          <span>
            {f.planned ? `${f.done} von ${f.planned} geplanten` : `${f.extra} Einheiten`}
            {f.planned > 0 && f.extra > 0 && `, dazu ${f.extra} ungeplante`}
            {f.min > 0 && `, ${fmtDuration(f.min)}`}
          </span>
        </li>
        {f.knee && (
          <li>
            <span>Knie</span>
            <span>{f.knee}</span>
          </li>
        )}
        {f.finger && (
          <li>
            <span>Finger</span>
            <span>{f.finger}</span>
          </li>
        )}
      </ul>
      <label>
        Bester Moment
        <input value={text} onChange={(e) => setBest(e.target.value)} placeholder="Was war richtig gut?" />
      </label>
      <div className="trk-label">Wie soll die nächste Woche werden?</div>
      <div className="seg" role="group" aria-label="Nächste Woche">
        {(Object.keys(NEXT_LABEL) as WeekReview['next'][]).map((k) => (
          <button key={k} className={saved?.next === k ? 'on' : ''} aria-pressed={saved?.next === k} onClick={() => decide(k)}>
            {NEXT_LABEL[k]}
          </button>
        ))}
      </div>
      <p className="hint">Dein Plan ändert sich dadurch nicht von selbst. Der Trainer-Chat liest die Antwort und passt die Woche mit dir an.</p>
    </div>
  )
}
