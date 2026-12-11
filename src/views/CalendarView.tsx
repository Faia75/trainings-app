import { useEffect, useMemo, useState } from 'react'
import { SessionCard } from '../components/SessionCard'
import { Legend } from '../components/Charts'
import { CLIMB_TYPES, ENDURANCE_TYPES, typeInfo } from '../lib/categories'
import { addDays, addMonths, dayLabel, fmtDuration, fromISO, monthKey, monthLabel, today, weekStart, WEEKDAYS } from '../lib/dates'
import { go } from '../lib/router'
import { useStore } from '../lib/store'
import type { Section, Session } from '../lib/types'

type Filter = 'all' | Section

export function CalendarView() {
  const { sessions, ensureRange } = useStore()
  const [month, setMonth] = useState(monthKey(today()))
  const [selected, setSelected] = useState(today())
  const [filter, setFilter] = useState<Filter>(() => (localStorage.getItem('ta-cal-filter') as Filter) || 'all')

  useEffect(() => localStorage.setItem('ta-cal-filter', filter), [filter])

  const first = month + '-01'
  const gridStart = weekStart(first)
  const days = useMemo(() => {
    const out: string[] = []
    let d = gridStart
    while (out.length < 42) {
      out.push(d)
      d = addDays(d, 1)
    }
    // letzte Zeile weglassen, wenn sie komplett im Folgemonat liegt
    return monthKey(out[35]) !== month ? out.slice(0, 35) : out
  }, [gridStart, month])

  useEffect(() => {
    ensureRange(days[0], days[days.length - 1])
  }, [days, ensureRange])

  const visible = sessions.filter((s) => filter === 'all' || s.section === filter)
  const byDay = useMemo(() => {
    const m = new Map<string, Session[]>()
    for (const s of visible) {
      const l = m.get(s.date) ?? []
      l.push(s)
      m.set(s.date, l)
    }
    return m
  }, [visible])

  const dayList = byDay.get(selected) ?? []
  const ws = weekStart(selected)
  const weekSessions = visible.filter((s) => s.date >= ws && s.date <= addDays(ws, 6))
  const weekDone = weekSessions.filter((s) => s.status === 'done')
  const weekPlanned = weekSessions.filter((s) => s.status === 'planned')
  const sum = (l: Session[]) => l.reduce((a, s) => a + (s.durationMin ?? 0), 0)

  const legendTypes = filter === 'climbing' ? CLIMB_TYPES : filter === 'endurance' ? ENDURANCE_TYPES : [...CLIMB_TYPES, ...ENDURANCE_TYPES]
  const present = new Set(visible.filter((s) => monthKey(s.date) === month).map((s) => s.type))

  const jump = (n: number) => {
    const m = addMonths(month, n)
    setMonth(m)
    setSelected(m === monthKey(today()) ? today() : m + '-01')
  }

  return (
    <div className="page">
      <div className="seg">
        {(['all', 'climbing', 'endurance'] as Filter[]).map((f) => (
          <button key={f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>
            {f === 'all' ? 'Alle' : f === 'climbing' ? 'Klettern' : 'Ausdauer'}
          </button>
        ))}
      </div>

      <div className="cal-head">
        <button className="icon" onClick={() => jump(-1)} aria-label="Vorheriger Monat">
          ‹
        </button>
        <h2 onClick={() => (setMonth(monthKey(today())), setSelected(today()))}>{monthLabel(month)}</h2>
        <button className="icon" onClick={() => jump(1)} aria-label="Nächster Monat">
          ›
        </button>
      </div>

      <div className="cal">
        {WEEKDAYS.map((w) => (
          <div key={w} className="wd">
            {w}
          </div>
        ))}
        {days.map((d) => {
          const list = byDay.get(d) ?? []
          const cls = ['day', monthKey(d) !== month && 'other', d === today() && 'today', d === selected && 'sel'].filter(Boolean).join(' ')
          return (
            <button key={d} className={cls} onClick={() => setSelected(d)}>
              <span className="num">{fromISO(d).getDate()}</span>
              <span className="chips">
                {list.slice(0, 4).map((s) => (
                  <span
                    key={s.id}
                    className={`chip ${s.status}`}
                    style={{ '--c': typeInfo(s.type).color } as React.CSSProperties}
                    title={s.title}
                  >
                    <span className="chip-label">{typeInfo(s.type).label}</span>
                  </span>
                ))}
                {list.length > 4 && <span className="more">+{list.length - 4}</span>}
              </span>
            </button>
          )
        })}
      </div>
      <Legend series={legendTypes.filter((t) => present.has(t)).map((t) => ({ key: t, label: typeInfo(t).label, color: typeInfo(t).color }))} />
      <p className="hint">Ausgefüllt = erledigt, umrandet = geplant</p>

      <div className="day-head">
        <h3>{dayLabel(selected)}</h3>
        <button className="btn small" onClick={() => go(`neu?date=${selected}`)}>
          + Einheit
        </button>
      </div>
      {dayList.length ? dayList.map((s) => <SessionCard key={s.id} s={s} />) : <p className="muted">Nichts eingetragen.</p>}

      <div className="week-sum card">
        <strong>Woche ab {fromISO(ws).getDate()}.{fromISO(ws).getMonth() + 1}.</strong>
        <span>
          Erledigt: {weekDone.length} Einheiten, {fmtDuration(sum(weekDone)) || '0 min'}
        </span>
        {weekPlanned.length > 0 && (
          <span>
            Noch geplant: {weekPlanned.length}, {fmtDuration(sum(weekPlanned))}
          </span>
        )}
      </div>
    </div>
  )
}

