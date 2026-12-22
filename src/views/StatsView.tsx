import { useEffect } from 'react'
import { StackedBars } from '../components/Charts'
import { LoadCard } from '../components/LoadCard'
import { SectionNav } from '../components/SectionNav'
import { GROUPS, groupColor, groupLabel, groupOf } from '../lib/categories'
import { fmtDuration, today } from '../lib/dates'
import { PeriodSwitch, historyStart, perLabel, periodMinutes, recentLabel, recentRange, usePeriod } from '../lib/period'
import { acwr } from '../lib/stats'
import { useStore } from '../lib/store'

/** Auswertung über alle Bereiche. */
export function StatsView() {
  const { sessions, ensureRange, config } = useStore()
  const [period, setPeriod] = usePeriod()
  useEffect(() => {
    ensureRange(historyStart(period), today())
  }, [ensureRange, period])
  const byGroup = GROUPS.map((g) => ({ g, rows: periodMinutes(sessions, period, (s) => groupOf(s) === g.key) }))
  const rr = recentRange(period)
  const recent = sessions.filter((s) => s.status === 'done' && s.date >= rr.from && s.date <= rr.to)
  return (
    <div className="page">
      <SectionNav section="all" tab="" />
      <PeriodSwitch value={period} onChange={setPeriod} />
      <div className="cols">
        <section>
          <h3>Stunden {perLabel(period)}</h3>
          <StackedBars
            rows={byGroup[0].rows.map((r, i) => ({ label: r.label, values: Object.fromEntries(byGroup.map((b) => [b.g.key, b.rows[i].total])) }))}
            series={GROUPS.map((g) => ({ key: g.key, label: g.label, color: groupColor(g.key) }))}
          />
        </section>
        <LoadCard title="Belastung alle Sportarten" v={acwr(sessions, today(), () => true, config)} />
        <section>
          <h3>{recentLabel(period)}</h3>
          <div className="counts">
            {GROUPS.map((g) => {
              const l = recent.filter((s) => groupOf(s) === g.key)
              return l.length ? (
                <div key={g.key} className="count" style={{ borderColor: groupColor(g.key) }}>
                  <strong>{l.length}×</strong> {groupLabel(g.key)}
                  <span className="muted">{fmtDuration(l.reduce((a, s) => a + (s.durationMin ?? 0), 0))}</span>
                </div>
              ) : null
            })}
            {!recent.length && <p className="muted">Noch keine Einheiten.</p>}
          </div>
        </section>
      </div>
    </div>
  )
}
