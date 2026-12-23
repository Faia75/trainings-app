import { addDays, dayLabel, today, WEEKDAYS } from '../lib/dates'
import { habitRows, isHabit, type HabitRow } from '../lib/habits'
import { useStore } from '../lib/store'
import type { Session } from '../lib/types'

const DOT = { done: 'erledigt', missed: 'ausgelassen', open: 'offen', none: 'nicht vorgesehen' } as const

const Dots = ({ row }: { row: HabitRow }) => (
  <span className="habit-dots" role="img" aria-label={row.days.map((d) => `${dayLabel(d.date)}: ${DOT[d.state]}`).join(', ')}>
    {row.days.map((d) => (
      <i key={d.date} className={d.state} />
    ))}
  </span>
)

/** Haken für heute, dazu die letzten 7 Tage. */
export function HabitTicks({ sessions }: { sessions: Session[] }) {
  const { save } = useStore()
  const t = today()
  const list = sessions.filter((s) => s.date === t && isHabit(s) && s.status !== 'skipped')
  if (!list.length) return null
  const rows = habitRows(sessions, addDays(t, -6), t, t)
  return (
    <section>
      <h3>Gewohnheiten</h3>
      <div className="card habits">
        {list.map((s) => {
          const row = rows.find((r) => r.title === s.title)!
          const on = s.status === 'done'
          return (
            <button key={s.id} className="habit" aria-pressed={on} onClick={() => save({ ...s, status: on ? 'planned' : 'done' }, s)}>
              <span className="habit-box">{on ? '✓' : ''}</span>
              <span>
                <b>{s.title}</b>
                <span className="sub">
                  letzte 7 Tage: {row.done} von {row.total}
                </span>
              </span>
              <Dots row={row} />
            </button>
          )
        })}
      </div>
    </section>
  )
}

/** Gewohnheiten einer Woche (Montag bis Sonntag). */
export function HabitWeek({ sessions, from }: { sessions: Session[]; from: string }) {
  const rows = habitRows(sessions, from, addDays(from, 6), today())
  if (!rows.length) return null
  return (
    <div className="card habits">
      {rows.map((r) => (
        <div key={r.title} className="habit">
          <span>
            <b>{r.title}</b>
            <span className="sub">
              {r.total ? `${r.done} von ${r.total} Tagen` : 'noch offen'} · {WEEKDAYS[0]} bis {WEEKDAYS[6]}
            </span>
          </span>
          <Dots row={r} />
        </div>
      ))}
    </div>
  )
}
