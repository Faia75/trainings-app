import { useEffect, useState } from 'react'
import { addDays, shortDate, today } from '../lib/dates'
import { isHabit } from '../lib/habits'
import { belongsTo, doneDays, ownSessions, plannedDays, rehabText } from '../lib/injuries'
import { go } from '../lib/router'
import { useStore } from '../lib/store'
import type { Injury, Session } from '../lib/types'
import { Answers, InjuryList } from '../views/InjuryView'
import { StackedBars } from './Charts'
import { ExerciseProgress } from './ExerciseProgress'
import { PartCharts } from './PartCharts'
import { DayRange } from './Recovery'

const KINDS = [
  { key: 'ex', label: 'Übungen', color: '#ec4899' },
  { key: 'roll', label: 'Rollen', color: '#a78bfa' },
  { key: 'visit', label: 'Physiotermin', color: '#38bdf8' },
]
const kindOf = (s: Session) => (s.type === 'physio' ? 'visit' : isHabit(s) ? 'roll' : 'ex')

/** Alles zu Physio und Reha auf einer Seite: was gemacht wurde, Schmerz, Fragen und Verlauf der Übungen. */
export function Physio() {
  const { config, sessions, ensureRange } = useStore()
  useEffect(() => {
    void ensureRange(addDays(today(), -182), today())
  }, [ensureRange])
  const [n, setN] = useState(30)
  const [sel, setSel] = useState('')
  const list = [...(config.injuries ?? [])].sort((a, b) => Number(!!a.healed) - Number(!!b.healed) || b.since.localeCompare(a.since))
  const i = list.find((x) => x.id === sel) ?? list[0]
  if (!i) return <InjuryList />
  return (
    <>
      {list.length > 1 && (
        <select aria-label="Verletzung" value={i.id} onChange={(e) => setSel(e.target.value)}>
          {list.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
              {x.healed ? ' (verheilt)' : ''}
            </option>
          ))}
        </select>
      )}
      <DayRange value={n} onChange={setN} />
      <div className="cols">
        <Done injury={i} n={n} />
        <PartCharts part={i.part} days={n} />
        <Answers injury={i} />
        <ExerciseProgress sessions={ownSessions(i, sessions)} title="Verlauf der Übungen" />
      </div>
    </>
  )
}

function Done({ injury: i, n }: { injury: Injury; n: number }) {
  const { sessions } = useStore()
  const t = today()
  const days = Array.from({ length: n }, (_, k) => addDays(t, k - n + 1))
  const done = sessions.filter((s) => s.status === 'done' && s.date >= days[0] && s.date <= t && belongsTo(i, s))
  const on = new Set(done.map((s) => s.date)).size
  const rows = days.map((d) => {
    const values: Record<string, number> = {}
    for (const s of done) if (s.date === d) values[kindOf(s)] = (values[kindOf(s)] ?? 0) + (s.durationMin ?? 0)
    return { label: shortDate(d), values }
  })
  return (
    <section className="recovery">
      <h3>Physio und Reha: {i.name}</h3>
      <h4>
        Gemacht <span className="muted">an {on} von {n} Tagen</span>
      </h4>
      {on ? <StackedBars unit="n" yLabel="Minuten" rows={rows} series={KINDS} /> : <p className="muted">In diesem Zeitraum noch nichts eingetragen.</p>}
      {i.exercises.length > 0 && (
        <div className="card rehab-ex">
          {i.exercises.map((e) => {
            const have = doneDays(e, sessions, t, n)
            const plan = plannedDays(e, i.since, t, n)
            return (
              <div key={e.id} className="rehab-row">
                <span>
                  <b>{e.name}</b>
                  <span className="sub">{rehabText(e)}</span>
                </span>
                <span className={`rehab-n ${have && have >= plan ? 'ok' : ''}`}>
                  {have}/{plan}
                </span>
              </div>
            )
          })}
        </div>
      )}
      <p className="hint">Rechts: gemachte und vorgesehene Tage im gewählten Zeitraum, frühestens ab dem {shortDate(i.since)}.</p>
      <button className="link-more" onClick={() => go(`reha/${encodeURIComponent(i.id)}`)}>
        Übungen und Fragen bearbeiten ›
      </button>
    </section>
  )
}
