import { useEffect, useMemo, useState } from 'react'
import { FormSection, WeekLoadSection } from '../components/FormCharts'
import { StackedBars } from '../components/Charts'
import { LoadCard } from '../components/LoadCard'
import { SectionNav } from '../components/SectionNav'
import { VerdictCard } from '../components/Verdict'
import { GROUPS, groupColor, groupLabel, groupOf } from '../lib/categories'
import { addDays, fmtDuration, shortDate, today } from '../lib/dates'
import { PeriodSwitch, historyStart, perLabel, periodMinutes, recentLabel, recentRange, usePeriod } from '../lib/period'
import { isHabit } from '../lib/habits'
import { acwr } from '../lib/stats'
import { useStore } from '../lib/store'

type Scope = 'endurance' | 'climbing' | 'all'
const SCOPES: { key: Scope; label: string; long: string }[] = [
  { key: 'endurance', label: 'Ausdauer', long: 'Ausdauer' },
  { key: 'climbing', label: 'Klettern', long: 'Klettern' },
  { key: 'all', label: 'Zusammen', long: 'alles zusammen' },
]

/** Auswertung über alle Bereiche. */
export function StatsView() {
  const { sessions, ensureRange, config } = useStore()
  const [period, setPeriod] = usePeriod()
  useEffect(() => {
    // Der Trainingsstand braucht Vorlauf und den Plan der nächsten Wochen
    const from = addDays(today(), period === 'year' ? -540 : -365)
    const h = historyStart(period)
    ensureRange(h < from ? h : from, addDays(today(), 28))
  }, [ensureRange, period])
  const [scope, setScope] = useState<Scope>('endurance')
  const inScope = useMemo(() => sessions.filter((s) => scope === 'all' || (scope === 'climbing' ? s.section === 'climbing' : s.section === 'endurance')), [sessions, scope])
  // Klettern wird erst seit Kurzem vollständig aufgezeichnet: vorher fehlt Last, die Kurve steigt anfangs zu steil
  const since = useMemo(() => sessions.filter((s) => s.section === 'climbing' && s.status === 'done' && s.source !== 'strava').reduce((a, s) => (!a || s.date < a ? s.date : a), ''), [sessions])
  const young = scope !== 'endurance' && since > addDays(today(), -84)
  // Freie Wochen betreffen nur die Ausdauer, Klettern bleibt geplant
  const free = scope === 'climbing' ? undefined : config.freeWeeks
  const byGroup = GROUPS.map((g) => ({ g, rows: periodMinutes(sessions, period, (s) => groupOf(s) === g.key) }))
  const rr = recentRange(period)
  const recent = sessions.filter((s) => s.status === 'done' && !isHabit(s) && s.date >= rr.from && s.date <= rr.to)
  return (
    <div className="page">
      <SectionNav section="all" tab="" />
      <VerdictCard />
      <PeriodSwitch value={period} onChange={setPeriod} />
      <div className="cols">
        <section>
          <h3>Trainingsstand</h3>
          <div className="seg">
            {SCOPES.map((x) => (
              <button key={x.key} className={scope === x.key ? 'on' : ''} onClick={() => setScope(x.key)}>
                {x.label}
              </button>
            ))}
          </div>
          {young && <p className="hint warn">Klettern ist erst seit dem {shortDate(since)} vollständig erfasst. Bis etwa {shortDate(addDays(since, 84))} zeigt die Kurve zu wenig Fitness und zu viel Ermüdung.</p>}
          <FormSection sessions={inScope} config={config} days={period === 'week' ? 42 : period === 'month' ? 120 : 365} free={free} />
        </section>
        <section>
          <h3>Last pro Woche: {SCOPES.find((x) => x.key === scope)!.long}</h3>
          <WeekLoadSection sessions={inScope} config={config} free={free} />
        </section>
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
