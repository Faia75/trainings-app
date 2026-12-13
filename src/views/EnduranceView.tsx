import { useEffect, useMemo, useState } from 'react'
import { SplitBar, StackedBars } from '../components/Charts'
import { SessionCard } from '../components/SessionCard'
import { ENDURANCE_TYPES, typeInfo } from '../lib/categories'
import { addDays, fmtDuration, today } from '../lib/dates'
import { go } from '../lib/router'
import { acwr, enduranceIntensity } from '../lib/stats'
import { PeriodSwitch, RECENT_DAYS, currentLabel, historyStart, perLabel, periodEnd, periodMinutes, periodStart, recentLabel, usePeriod } from '../lib/period'
import { useStore } from '../lib/store'
import type { EnduranceType, Session } from '../lib/types'
import { LoadCard } from './ClimbingView'

export function EnduranceView() {
  const { sessions, ensureRange, config } = useStore()
  const [sport, setSport] = useState<EnduranceType | 'all'>('all')
  const [period, setPeriod] = usePeriod()
  useEffect(() => {
    const h = historyStart(period)
    ensureRange(h < addDays(today(), -180) ? h : addDays(today(), -180), addDays(today(), 60))
  }, [ensureRange, period])

  const all = useMemo(() => sessions.filter((s) => s.section === 'endurance'), [sessions])
  const list = sport === 'all' ? all : all.filter((s) => s.type === sport)
  const rows = periodMinutes(list, period)

  const since = addDays(today(), 1 - RECENT_DAYS[period])
  const recent = list.filter((s) => s.status === 'done' && s.date >= since && s.date <= today())
  const minBy = (i: string | undefined) =>
    recent.filter((s) => (enduranceIntensity(s, config) ?? 'unknown') === i).reduce((a, s) => a + (s.durationMin ?? 0), 0)
  const easy = minBy('easy')
  const hard = minBy('hard') + minBy('moderate')
  const unknown = minBy('unknown')

  const ws = periodStart(period, today())
  const we = periodEnd(period, ws)
  const week = all.filter((s) => s.date >= ws && s.date <= we)
  const sports = ENDURANCE_TYPES.filter((t) => week.some((s) => s.type === t))
  const used = ENDURANCE_TYPES.filter((t) => all.some((s) => s.type === t))

  return (
    <div className="page">
      <div className="tabs scroll">
        <button className={sport === 'all' ? 'on' : ''} onClick={() => setSport('all')}>
          Alle
        </button>
        {used.map((t) => (
          <button key={t} className={sport === t ? 'on' : ''} onClick={() => setSport(t)}>
            {typeInfo(t).icon} {typeInfo(t).label}
          </button>
        ))}
      </div>

      <PeriodSwitch value={period} onChange={setPeriod} />
      <section>
        <h3>Stunden {perLabel(period)}</h3>
        <StackedBars
          rows={rows.map((r) => ({ label: r.label, values: r.byType as Record<string, number> }))}
          series={ENDURANCE_TYPES.map((t) => ({ key: t, label: typeInfo(t).label, color: typeInfo(t).color }))}
        />
      </section>

      <section className="grid2">
        <div className="card">
          <span className="label">Intensität ({recentLabel(period)})</span>
          <SplitBar
            parts={[
              { label: 'Locker', value: easy, color: '#22c55e' },
              { label: 'Hart', value: hard, color: '#ef4444' },
              { label: 'Unbekannt', value: unknown, color: '#64748b' },
            ]}
          />
          <span className="sub muted">Locker = Ø Puls ≤ {config.hrEasyMax}, ohne Puls geschätzt über Strava Relative Effort. Ziel für Grundlage: ~80 % locker.</span>
        </div>
        <LoadCard title="Belastung Ausdauer" v={acwr(all, today(), () => true)} />
      </section>

      <section>
        <h3>{currentLabel(period)}: geplant vs. gemacht</h3>
        {sports.length ? (
          <table className="results">
            <thead>
              <tr>
                <th>Sport</th>
                <th>Geplant</th>
                <th>Gemacht</th>
              </tr>
            </thead>
            <tbody>
              {sports.map((t) => {
                const p = sumMin(week.filter((s) => s.type === t && s.status === 'planned'))
                const d = sumMin(week.filter((s) => s.type === t && s.status === 'done'))
                return (
                  <tr key={t}>
                    <td>
                      {typeInfo(t).icon} {typeInfo(t).label}
                    </td>
                    <td>{fmtDuration(p) || '–'}</td>
                    <td>{fmtDuration(d) || '–'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        ) : (
          <p className="muted">Noch nichts in diesem Zeitraum.</p>
        )}
        {week
          .filter((s) => s.status === 'planned')
          .map((s) => (
            <SessionCard key={s.id} s={s} showDate />
          ))}
      </section>

      <div className="actions">
        <button className="btn" onClick={() => go('neu?type=' + (sport === 'all' ? 'ride' : sport))}>
          + Einheit planen / eintragen
        </button>
      </div>

      <section>
        <h3>Aktivitäten</h3>
        {list
          .filter((s) => s.status === 'done')
          .reverse()
          .slice(0, 50)
          .map((s) => (
            <SessionCard key={s.id} s={s} showDate />
          ))}
        {!list.some((s) => s.status === 'done') && (
          <p className="muted">Noch keine Aktivitäten. Sobald der Strava-Sync eingerichtet ist, erscheinen sie hier automatisch.</p>
        )}
      </section>
    </div>
  )
}

const sumMin = (l: Session[]) => l.reduce((a, s) => a + (s.durationMin ?? 0), 0)
