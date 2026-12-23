import { useEffect, useMemo } from 'react'
import { DateLines, StackedBars } from '../components/Charts'
import { ExerciseProgress } from '../components/ExerciseProgress'
import { HabitWeek } from '../components/Habits'
import { isHabit } from '../lib/habits'
import { kneeRows } from '../lib/knee'
import { limitsOf } from '../lib/readiness'
import { HEALTH_TABS, SectionNav } from '../components/SectionNav'
import { HEALTH_TYPES, typeInfo } from '../lib/categories'
import { addDays, fmtDuration, shortDate, today, weekStart } from '../lib/dates'
import { PeriodSwitch, historyStart, perLabel, periodMinutes, recentLabel, recentRange, usePeriod } from '../lib/period'
import { go } from '../lib/router'
import { useStore } from '../lib/store'
import { TypeList } from './ClimbingView'
import { SessionCard } from '../components/SessionCard'
import { CategoryToggles, useHidden } from '../lib/hidden'

// Bereich "Mobilität & Physio": Mobilität, Dehnen, Verletzungsprävention, Physio, Knie-Rehab.
export function HealthView({ tab = 'uebersicht' }: { tab?: string }) {
  const { sessions, ensureRange } = useStore()
  const [period, setPeriod] = usePeriod()
  useEffect(() => {
    const h = historyStart(period)
    ensureRange(h < addDays(today(), -365) ? h : addDays(today(), -365), addDays(today(), 60))
  }, [ensureRange, period])
  const list = useMemo(() => sessions.filter((s) => s.section === 'health'), [sessions])
  const cur = HEALTH_TABS.find((t) => t.key === tab) ?? HEALTH_TABS[0]

  return (
    <div className="page">
      <SectionNav section="health" tab={cur.key} />
      <PeriodSwitch value={period} onChange={setPeriod} />
      {cur.type ? (
        <TypeList period={period} type={cur.type} list={list.filter((s) => s.type === cur.type && !isHabit(s))}>
          {cur.type === 'rehab' && (
            <>
              <ExerciseProgress sessions={sessions.filter((s) => s.section === 'health')} title="Knie-Übungen" />
              <KneeCharts />
            </>
          )}
        </TypeList>
      ) : (
        <Overview list={list} period={period} />
      )}
    </div>
  )
}

function Overview({ list: all, period }: { list: import('../lib/types').Session[]; period: import('../lib/period').Period }) {
  const [hidden, toggle] = useHidden('health')
  const list = all.filter((s) => !hidden.has(s.type))
  const rows = periodMinutes(list, period)
  const rr = recentRange(period)
  const recent = list.filter((s) => s.status === 'done' && s.date >= rr.from && s.date <= rr.to)
  const units = recent.filter((s) => !isHabit(s))
  const days = new Set(recent.map((s) => s.date)).size
  const upcoming = list.filter((s) => s.status === 'planned' && s.date >= today() && !isHabit(s)).slice(0, 5)
  return (
    <>
      <div className="actions">
        <button className="btn primary" onClick={() => go('neu?type=mobility')}>
          + Einheit
        </button>
      </div>
      <div className="cols">
      <section>
        <h3>Stunden {perLabel(period)}</h3>
        <StackedBars
          rows={rows.map((r) => ({ label: r.label, values: r.byType as Record<string, number> }))}
          series={HEALTH_TYPES.map((t) => ({ key: t, label: typeInfo(t).label, color: typeInfo(t).color }))}
          legend={false}
        />
        <CategoryToggles hidden={hidden} onToggle={toggle} items={HEALTH_TYPES.map((t) => ({ key: t, label: typeInfo(t).label, color: typeInfo(t).color, has: all.some((s) => s.type === t && s.status === 'done') }))} />
      </section>
      <section>
        <h3>{recentLabel(period)}</h3>
        <p className="muted">
          An {days} von {rr.days} Tagen etwas für Beweglichkeit und Prävention gemacht.
        </p>
        <div className="counts">
          {HEALTH_TYPES.map((t) => {
            const l = units.filter((s) => s.type === t)
            if (!l.length) return null
            return (
              <div key={t} className="count" style={{ borderColor: typeInfo(t).color }}>
                <strong>{l.length}×</strong> {typeInfo(t).label}
                <span className="muted">{fmtDuration(l.reduce((a, s) => a + (s.durationMin ?? 0), 0))}</span>
              </div>
            )
          })}
        </div>
      </section>
      {list.some((s) => isHabit(s) && s.date >= weekStart(today())) && (
        <section>
          <h3>Gewohnheiten diese Woche</h3>
          <HabitWeek sessions={list} from={weekStart(today())} />
        </section>
      )}
      {upcoming.length > 0 && (
        <section>
          <h3>Als Nächstes geplant</h3>
          {upcoming.map((s) => (
            <SessionCard key={s.id} s={s} showDate />
          ))}
        </section>
      )}
      </div>
    </>
  )
}

/** Knieschmerz über die Zeit neben den Laufkilometern pro Woche. */
function KneeCharts() {
  const { sessions, checks, config } = useStore()
  const from = addDays(today(), -84)
  const list = sessions.filter((s) => s.status === 'done' && s.date >= from && s.pain)
  const pts = (k: 'knee' | 'knee1h' | 'kneeNext') => list.filter((s) => s.pain![k] !== undefined).map((s) => ({ date: s.date, value: s.pain![k]! }))
  const series = [
    { key: 'check', label: 'Tages-Check', color: '#94a3b8', points: Object.entries(checks).filter(([d, c]) => d >= from && c.knee !== undefined).map(([date, c]) => ({ date, value: c.knee! })).sort((a, b) => a.date.localeCompare(b.date)) },
    { key: 'knee', label: 'während', color: '#f59e0b', points: pts('knee') },
    { key: 'knee1h', label: '1 h danach', color: '#f472b6', points: pts('knee1h') },
    { key: 'kneeNext', label: 'nächster Morgen', color: '#60a5fa', points: pts('kneeNext') },
  ]
  const limit = limitsOf(config).kneeNoRun
  const rows = kneeRows(sessions, checks, limit, addDays(today(), -182))
  const w0 = weekStart(today())
  const weeks = Array.from({ length: 12 }, (_, i) => addDays(w0, -7 * (11 - i)))
  const km = weeks.map((w) => sessions.filter((s) => s.type === 'run' && s.status === 'done' && weekStart(s.date) === w).reduce((a, s) => a + (s.endurance?.distanceKm ?? 0), 0))
  return (
    <>
      <section>
        <h3>Knieschmerz (0–10)</h3>
        {series.some((s) => s.points.length) ? (
          <DateLines series={series} unit="/10" min={0} max={10} digits={0} />
        ) : (
          <p className="muted">Noch keine Angaben. Die App fragt auf der Seite „Heute“ nach Läufen, Ski- und Bergtagen sowie nach Rad und Langlauf ab 1 h.</p>
        )}
        <p className="hint">Startwert zum Steuern: bis 2/10 während der Einheit und eine Stunde danach wieder wie vorher. Gleiche das mit deiner Physio ab.</p>
      </section>
      <section>
        <h3>Knie nach Ausdauer, letztes halbes Jahr</h3>
        {rows.length ? (
          <table className="results levels">
            <thead>
              <tr>
                <th>Sport</th>
                <th>Ruhig bis</th>
                <th>Reaktion ab</th>
                <th>Höchster</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.type}>
                  <td>
                    {typeInfo(r.type).icon} {typeInfo(r.type).label} <span className="muted">{r.n}×</span>
                  </td>
                  <td>{fmtDuration(r.calmMax) || '–'}</td>
                  <td>{fmtDuration(r.reactMin) || '–'}</td>
                  <td>{r.worst}/10</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="muted">Noch keine Angaben zu Ausdauereinheiten.</p>
        )}
        <p className="hint">
          Reaktion = ab {limit}/10 während der Einheit, danach oder am nächsten Morgen. Der Tages-Check vom Folgetag zählt mit. Ab etwa fünf Einheiten pro Sport siehst du ein Muster.
        </p>
      </section>
      <section>
        <h3>Laufkilometer pro Woche</h3>
        <StackedBars unit="n" yLabel="km" rows={weeks.map((w, i) => ({ label: shortDate(w), values: { run: km[i] } }))} series={[{ key: 'run', label: 'Laufen', color: typeInfo('run').color }]} legend={false} />
      </section>
    </>
  )
}
