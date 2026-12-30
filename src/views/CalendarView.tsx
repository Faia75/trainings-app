import { safeSet } from '../lib/idb'
import { useEffect, useMemo, useState } from 'react'
import { SessionCard } from '../components/SessionCard'
import { Bolt } from '../components/Bolt'
import { GROUPS, groupColor, groupLabel, groupOf, isInterval, sessionColor, sessionIcon, typeInfo, typesOf } from '../lib/categories'
import { addDays, dayLabel, fmtDuration, fromISO, MONTHS_SHORT, monthKey, monthLabel, today, weekStart, WEEKDAYS } from '../lib/dates'
import { CategoryToggles, useHidden } from '../lib/hidden'
import { periodEnd, periodShift, periodStart, usePeriod, type Period } from '../lib/period'
import { go } from '../lib/router'
import { SECTIONS, loadSection, saveSection, type SectionFilter } from '../components/SectionNav'
import { useStore } from '../lib/store'
import { isHabit } from '../lib/habits'
import { sessionDetails, shortMetric } from '../lib/details'
import type { Group, Session } from '../lib/types'

type Filter = SectionFilter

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

/** Kurz fürs iPhone, damit der Balken in eine Zeile passt */
function shortTitle(p: Period, start: string) {
  const a = fromISO(start)
  if (p === 'year') return start.slice(0, 4)
  if (p === 'month') return `${MONTHS_SHORT[a.getMonth()]} ${a.getFullYear()}`
  const b = fromISO(addDays(start, 6))
  return `${a.getDate()}.${a.getMonth() === b.getMonth() ? '' : `${a.getMonth() + 1}.`}–${b.getDate()}.${b.getMonth() + 1}.`
}

export function CalendarView() {
  const { sessions, ensureRange, config } = useStore()
  const [period, setPeriod] = usePeriod()
  const [selected, setSelected] = useState(today())
  const [filter, setFilterState] = useState<Filter>(loadSection)
  const setFilter = (f: Filter) => {
    setFilterState(f)
    saveSection(f)
  }
  const [showFilter, setShowFilter] = useState(false)
  // Übersicht = nur Kategorie, Detail = Aktivität mit Titel und Kennzahlen
  const [detail, setDetailState] = useState(() => localStorage.getItem('ta-cal-view') === 'detail')
  const setDetail = (v: boolean) => {
    setDetailState(v)
    safeSet('ta-cal-view', v ? 'detail' : 'overview')
  }

  const start = periodStart(period, selected)
  const end = periodEnd(period, start)
  const month = monthKey(selected)
  const days = useMemo(() => monthGrid(month), [month])
  const from = period === 'month' ? days[0] : start
  const to = period === 'month' ? days[days.length - 1] : end

  useEffect(() => {
    ensureRange(from, to)
  }, [from, to, ensureRange])

  // Ein-/ausgeblendete Kategorien (je Bereich gemerkt), wie die Kalenderliste in einem normalen Kalender
  const [hidden, toggleHidden] = useHidden(filter)
  const catKey = (s: Session) => (filter === 'all' ? groupOf(s) : s.type)
  const inSection = sessions.filter((s) => filter === 'all' || s.section === filter)
  const shown = inSection.filter((s) => !hidden.has(catKey(s)))
  // Gewohnheiten (Blackroll) nur als kleiner Punkt: sie sollen die Trainings nicht überdecken
  const visible = shown.filter((s) => !isHabit(s))
  const habits = useMemo(() => {
    const m = new Map<string, Session[]>()
    for (const s of shown) if (isHabit(s) && s.status !== 'skipped') m.set(s.date, [...(m.get(s.date) ?? []), s])
    return m
  }, [shown])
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
  const inPeriodAll = inSection.filter((s) => s.date >= start && s.date <= end)
  const present = new Set(inPeriodAll.map((s) => s.type))
  const presentGroups = new Set(inPeriodAll.map((s) => groupOf(s)))
  const showIv = filter !== 'all' // In der Alle-Ansicht keine Intervall-Blitze
  const hasInterval = showIv && inPeriod.some(isInterval)

  const toggles =
    filter === 'all'
      ? GROUPS.map((g) => ({ key: g.key as string, label: g.label, color: groupColor(g.key), has: presentGroups.has(g.key) }))
      : legendTypes.map((t) => ({ key: t as string, label: typeInfo(t).label, color: typeInfo(t).color, has: present.has(t) }))
  // Knopf hervorheben, solange etwas ausgeblendet ist
  const filtered = filter !== 'all' || hidden.size > 0

  const jump = (n: number) => {
    const s = periodShift(period, start, n)
    const t = today()
    setSelected(t >= s && t <= periodEnd(period, s) ? t : s)
  }
  const dayList = byDay.get(selected) ?? []

  return (
    <div className="page">
      <div className="cal-head">
        <button className="icon" onClick={() => jump(-1)} aria-label="Zurück">
          ‹
        </button>
        <h2 onClick={() => setSelected(today())}>
          <span className="cal-long">{periodTitle(period, start)}</span>
          <span className="cal-short">{shortTitle(period, start)}</span>
        </h2>
        <button className="icon" onClick={() => jump(1)} aria-label="Weiter">
          ›
        </button>
        <span className="cal-tools">
          <select value={period} onChange={(e) => setPeriod(e.target.value as Period)} aria-label="Zeitraum">
            <option value="week">Woche</option>
            <option value="month">Monat</option>
            <option value="year">Jahr</option>
          </select>
          <button className={`cal-tool ${detail ? 'on' : ''}`} aria-pressed={detail} aria-label="Details anzeigen" onClick={() => setDetail(!detail)}>
            ☰
          </button>
          <button className={`cal-tool ${showFilter || filtered ? 'on' : ''}`} aria-expanded={showFilter} onClick={() => setShowFilter(!showFilter)}>
            Filter
          </button>
        </span>
      </div>
      {showFilter && (
        <div className="card cal-filter">
          <div className="seg">
            {SECTIONS.map((f) => (
              <button key={f.key} className={filter === f.key ? 'on' : ''} onClick={() => setFilter(f.key)}>
                {f.label}
              </button>
            ))}
          </div>
          <CategoryToggles hidden={hidden} onToggle={toggleHidden} items={toggles} />
        </div>
      )}

      {period === 'month' && (
        <div className={`cal ${detail ? 'detail' : ''}`}>
          {WEEKDAYS.map((w) => (
            <div key={w} className="wd">
              {w}
            </div>
          ))}
          {days.map((d) => {
            const list = byDay.get(d) ?? []
            const max = detail ? 3 : 4
            const cls = ['day', monthKey(d) !== month && 'other', d === today() && 'today', d === selected && 'sel'].filter(Boolean).join(' ')
            return (
              <button key={d} className={cls} onClick={() => setSelected(d)}>
                <span className="num">
                  {fromISO(d).getDate()}
                  {habits.has(d) && <i className={`habit-dot ${habits.get(d)!.every((s) => s.status === 'done') ? 'done' : ''}`} title={habits.get(d)!.map((s) => s.title).join(', ')} />}
                </span>
                <span className="chips">
                  {list.slice(0, max).map((s) =>
                    detail ? (
                      <span key={s.id} className={`dchip ${s.status}`} style={{ '--c': sessionColor(s, filter) } as React.CSSProperties} title={s.title}>
                        <b>
                          <span className="dchip-icon">{sessionIcon(s)} </span>
                          {s.title}
                        </b>
                        <small>
                          {shortMetric(s)}
                          {showIv && isInterval(s) && <Bolt size={9} />}
                        </small>
                      </span>
                    ) : (
                      <span key={s.id} className={`chip ${s.status} ${showIv && isInterval(s) ? 'iv' : ''}`} style={{ '--c': sessionColor(s, filter) } as React.CSSProperties} title={s.title}>
                        <span className="chip-label">{filter === 'all' ? groupLabel(groupOf(s)) : typeInfo(s.type).label}</span>
                      </span>
                    ),
                  )}
                  {list.length > max && <span className="more">+{list.length - max}</span>}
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
                {detail ? (
                  list.map((s) => <SessionCard key={s.id} s={s} mode={filter} details={sessionDetails(s, config, { noMeta: true }).slice(0, 3)} />)
                ) : (
                  <div className="wk-pills">
                    {list.map((s) => (
                      <button
                        key={s.id}
                        className={`wk-pill ${s.status}`}
                        style={{ '--c': sessionColor(s, filter) } as React.CSSProperties}
                        onClick={() => go(`s/${encodeURIComponent(s.id)}`)}
                      >
                        <i />
                        {filter === 'all' ? groupLabel(groupOf(s)) : typeInfo(s.type).label}
                        {s.durationMin ? <span>{fmtDuration(s.durationMin)}</span> : null}
                        {showIv && isInterval(s) && <Bolt size={10} />}
                      </button>
                    ))}
                  </div>
                )}
                <HabitLine list={habits.get(d)} />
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
                {detail && <MonthBar list={done.filter((s) => monthKey(s.date) === m)} filter={filter} />}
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

      {hasInterval && (
        <p className="hint">
          <Bolt size={12} /> Roter Blitz = Intervall-Einheit
        </p>
      )}
      <p className="hint">
        {detail && period === 'year' ? 'Balken = Stunden je Kategorie im Monat. ' : ''}
        {period === 'year' ? 'Mehrere Einheiten am Tag = geteiltes Kästchen (längste links). Monat antippen für Monatsansicht, Tag für Wochenansicht.' : `Ausgefüllt = erledigt, umrandet = geplant${habits.size ? ', kleiner Punkt beim Datum = Gewohnheit' : ''}`}
      </p>

      {period === 'month' && (
        <>
          <div className="day-head">
            <h3>{dayLabel(selected)}</h3>
            <button className="btn small" onClick={() => go(`neu?date=${selected}`)}>
              + Einheit
            </button>
          </div>
          {dayList.length ? dayList.map((s) => <SessionCard key={s.id} s={s} mode={filter} details={detail ? sessionDetails(s, config, { noMeta: true }).slice(0, 3) : undefined} />) : <p className="muted">Nichts eingetragen.</p>}
          <HabitLine list={habits.get(selected)} />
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

/** Gewohnheiten eines Tages als eine unauffällige Zeile. */
function HabitLine({ list }: { list?: Session[] }) {
  if (!list?.length) return null
  return (
    <div className="habit-line">
      {list.map((s) => (
        <button key={s.id} onClick={() => go(`s/${encodeURIComponent(s.id)}`)}>
          {s.status === 'done' ? '✓' : '○'} {s.title}
        </button>
      ))}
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

/** Detailansicht Jahr: Stunden des Monats als Balken, nach Kategorie (bzw. Gruppe) aufgeteilt. */
function MonthBar({ list, filter }: { list: Session[]; filter: Filter }) {
  const by = new Map<string, { min: number; color: string; label: string }>()
  for (const s of list) {
    const k = filter === 'all' ? groupOf(s) : s.type
    const cur = by.get(k) ?? { min: 0, color: sessionColor(s, filter), label: filter === 'all' ? groupLabel(groupOf(s)) : typeInfo(s.type).label }
    cur.min += s.durationMin ?? 0
    by.set(k, cur)
  }
  const total = [...by.values()].reduce((a, v) => a + v.min, 0)
  if (!total) return <div className="month-bar empty" />
  return (
    <div className="month-bar" title={[...by.values()].map((v) => `${v.label} ${fmtDuration(v.min)}`).join(', ')}>
      {[...by.values()]
        .sort((a, b) => b.min - a.min)
        .map((v) => (
          <i key={v.label} style={{ flex: v.min, background: v.color }} />
        ))}
    </div>
  )
}
