import { useEffect, useMemo, useState } from 'react'
import { SessionCard } from '../components/SessionCard'
import { Legend } from '../components/Charts'
import { Bolt } from '../components/Bolt'
import { GROUPS, groupColor, groupLabel, groupOf, isInterval, sessionColor, typeInfo, typesOf } from '../lib/categories'
import { addDays, dayLabel, fmtDuration, fromISO, monthKey, monthLabel, today, weekStart, WEEKDAYS } from '../lib/dates'
import { PeriodSwitch, periodEnd, periodShift, periodStart, usePeriod, type Period } from '../lib/period'
import { go } from '../lib/router'
import { SectionNav, loadSection, type SectionFilter } from '../components/SectionNav'
import { useStore } from '../lib/store'
import type { Group, Session } from '../lib/types'

type Filter = SectionFilter

const MONTHS_SHORT = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']
const sum = (l: Session[]) => l.reduce((a, s) => a + (s.durationMin ?? 0), 0)

/** Alle Tage des Monatsrasters (Mo–So), 5 oder 6 Zeilen. */
function monthGrid(month: string) {
  const out: string[] = []
  let d = weekStart(month + '-01')
  while (out.length < 42) {
    out.push(d)
    d = addDays(d, 1)
  }
  return monthKey(out[35]) !== month ? out.slice(0, 35) : out
}

function periodTitle(p: Period, start: string) {
  if (p === 'month') return monthLabel(monthKey(start))
  if (p === 'year') return start.slice(0, 4)
  const end = addDays(start, 6)
  const a = fromISO(start)
  const b = fromISO(end)
  return a.getMonth() === b.getMonth()
    ? `${a.getDate()}.–${b.getDate()}. ${MONTHS_SHORT[b.getMonth()]} ${b.getFullYear()}`
    : `${a.getDate()}. ${MONTHS_SHORT[a.getMonth()]} – ${b.getDate()}. ${MONTHS_SHORT[b.getMonth()]} ${b.getFullYear()}`
}

export function CalendarView() {
  const { sessions, ensureRange } = useStore()
  const [period, setPeriod] = usePeriod()
  const [selected, setSelected] = useState(today())
  const [filter, setFilter] = useState<Filter>(loadSection)

  const start = periodStart(period, selected)
  const end = periodEnd(period, start)
  const month = monthKey(selected)
  const days = useMemo(() => monthGrid(month), [month])
  const from = period === 'month' ? days[0] : start
  const to = period === 'month' ? days[days.length - 1] : end

  useEffect(() => {
    ensureRange(from, to)
  }, [from, to, ensureRange])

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

  const inPeriod = visible.filter((s) => s.date >= start && s.date <= end)
  const done = inPeriod.filter((s) => s.status === 'done')
  const planned = inPeriod.filter((s) => s.status === 'planned')

  const legendTypes = typesOf(filter)
  const present = new Set(inPeriod.map((s) => s.type))
  const presentGroups = new Set(inPeriod.map((s) => groupOf(s)))
  const showIv = filter !== 'all' // In der Alle-Ansicht keine Intervall-Blitze
  const hasInterval = showIv && inPeriod.some(isInterval)

  const jump = (n: number) => {
    const s = periodShift(period, start, n)
    const t = today()
    setSelected(t >= s && t <= periodEnd(period, s) ? t : s)
  }
  const dayList = byDay.get(selected) ?? []

  return (
    <div className="page">
      <SectionNav section={filter} tab="kalender" onSection={setFilter} />
      <PeriodSwitch value={period} onChange={setPeriod} />

      <div className="cal-head">
        <button className="icon" onClick={() => jump(-1)} aria-label="Zurück">
          ‹
        </button>
        <h2 onClick={() => setSelected(today())}>{periodTitle(period, start)}</h2>
        <button className="icon" onClick={() => jump(1)} aria-label="Weiter">
          ›
        </button>
      </div>

      {period === 'month' && (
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
                    <span key={s.id} className={`chip ${s.status} ${showIv && isInterval(s) ? 'iv' : ''}`} style={{ '--c': sessionColor(s, filter) } as React.CSSProperties} title={s.title}>
                      <span className="chip-label">
                        {filter === 'all' ? groupLabel(groupOf(s)) : typeInfo(s.type).label}
                      </span>
                    </span>
                  ))}
                  {list.length > 4 && <span className="more">+{list.length - 4}</span>}
                </span>
              </button>
            )
          })}
        </div>
      )}

      {period === 'week' && (
        <div className="week-list">
          {Array.from({ length: 7 }, (_, i) => addDays(start, i)).map((d) => {
            const list = byDay.get(d) ?? []
            return (
              <div key={d} className={`week-day ${d === today() ? 'today' : ''}`}>
                <div className="week-day-head">
                  <span>{dayLabel(d)}</span>
                  <span className="muted">{fmtDuration(sum(list.filter((s) => s.status === 'done')))}</span>
                  <button className="icon add" onClick={() => go(`neu?date=${d}`)} aria-label="Einheit hinzufügen">
                    +
                  </button>
                </div>
                {list.map((s) => (
                  <SessionCard key={s.id} s={s} mode={filter} />
                ))}
              </div>
            )
          })}
        </div>
      )}

      {period === 'year' && (
        <div className="year-grid">
          {Array.from({ length: 12 }, (_, i) => `${start.slice(0, 4)}-${String(i + 1).padStart(2, '0')}`).map((m) => {
            const grid = monthGrid(m)
            const mins = sum(done.filter((s) => monthKey(s.date) === m))
            return (
              <div key={m} className="year-month">
                <button
                  className="year-month-head"
                  onClick={() => {
                    setSelected(m === monthKey(today()) ? today() : m + '-01')
                    setPeriod('month')
                  }}
                >
                  <b>{MONTHS_SHORT[Number(m.slice(5)) - 1]}</b>
                  <span>{mins ? fmtDuration(mins) : ''}</span>
                </button>
                <div className="mini-cal">
                  {grid.map((d) => {
                    if (monthKey(d) !== m) return <i key={d} className="empty" />
                    const list = (byDay.get(d) ?? []).filter((s) => s.status !== 'skipped')
                    const doneList = list.filter((s) => s.status === 'done').sort((a, b) => (b.durationMin ?? 0) - (a.durationMin ?? 0))
                    const main = doneList[0] ?? list[0]
                    // Mehrere Einheiten: Kästchen in gleich breite Streifen teilen (max. 3, längste zuerst)
                    const cols = [...new Set(doneList.map((s) => sessionColor(s, filter)))].slice(0, 3)
                    const bg =
                      cols.length > 1
                        ? `linear-gradient(90deg, ${cols.map((c, i) => `${c} ${(i * 100) / cols.length}% ${((i + 1) * 100) / cols.length}%`).join(', ')})`
                        : undefined
                    return (
                      <i
                        key={d}
                        className={`${d === today() ? 'today' : ''} ${main && !doneList.length ? 'planned' : ''} ${showIv && list.some(isInterval) ? 'iv' : ''}`}
                        style={main ? ({ '--c': sessionColor(main, filter), ...(bg ? { background: bg } : {}) } as React.CSSProperties) : undefined}
                        data-on={main ? '1' : undefined}
                        onClick={() => {
                          setSelected(d)
                          setPeriod('week')
                        }}
                      />
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      )}

      <Legend
        series={[
          ...(filter === 'all'
            ? GROUPS.filter((g) => presentGroups.has(g.key)).map((g) => ({ key: g.key, label: g.label, color: groupColor(g.key) }))
            : legendTypes.filter((t) => present.has(t)).map((t) => ({ key: t, label: typeInfo(t).label, color: typeInfo(t).color }))),
        ]}
      />
      {hasInterval && (
        <p className="hint">
          <Bolt size={12} /> Roter Blitz = Intervall-Einheit
        </p>
      )}
      <p className="hint">
        {period === 'year' ? 'Mehrere Einheiten am Tag = geteiltes Kästchen (längste links). Monat antippen für Monatsansicht, Tag für Wochenansicht.' : 'Ausgefüllt = erledigt, umrandet = geplant'}
      </p>

      {period === 'month' && (
        <>
          <div className="day-head">
            <h3>{dayLabel(selected)}</h3>
            <button className="btn small" onClick={() => go(`neu?date=${selected}`)}>
              + Einheit
            </button>
          </div>
          {dayList.length ? dayList.map((s) => <SessionCard key={s.id} s={s} mode={filter} />) : <p className="muted">Nichts eingetragen.</p>}
        </>
      )}

      <div className="week-sum card">
        <strong>
          {period === 'week' ? 'Woche' : period === 'month' ? monthLabel(month) : `Jahr ${start.slice(0, 4)}`}
        </strong>
        <span>
          Erledigt: {done.length} Einheiten, {fmtDuration(sum(done)) || '0 min'}
        </span>
        {planned.length > 0 && (
          <span>
            Noch geplant: {planned.length}, {fmtDuration(sum(planned))}
          </span>
        )}
        <TypeBreakdown list={done} byGroup={filter === 'all'} />
      </div>
    </div>
  )
}

/** Stunden je Kategorie im Zeitraum. */
function TypeBreakdown({ list, byGroup }: { list: Session[]; byGroup?: boolean }) {
  const by = new Map<string, number>()
  for (const s of list) {
    const k = byGroup ? groupOf(s) : s.type
    by.set(k, (by.get(k) ?? 0) + (s.durationMin ?? 0))
  }
  const info = (k: string) =>
    byGroup ? { color: groupColor(k as Group), label: groupLabel(k as Group) } : { color: typeInfo(k as Session['type']).color, label: typeInfo(k as Session['type']).label }
  const rows = [...by.entries()].sort((a, b) => b[1] - a[1])
  if (rows.length < 2) return null
  return (
    <span className="type-break">
      {rows.map(([t, m]) => (
        <span key={t}>
          <i style={{ background: info(t).color }} />
          {info(t).label} {fmtDuration(m)}
        </span>
      ))}
    </span>
  )
}
