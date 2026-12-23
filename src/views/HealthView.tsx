import { useEffect, useMemo } from 'react'
import { StackedBars } from '../components/Charts'
import { ExerciseProgress } from '../components/ExerciseProgress'
import { HabitWeek } from '../components/Habits'
import { isHabit } from '../lib/habits'
import { activeInjuries, trackedParts } from '../lib/injuries'
import { PartCharts } from '../components/PartCharts'
import { InjuryList } from './InjuryView'
import { HEALTH_TABS, SectionNav } from '../components/SectionNav'
import { HEALTH_TYPES, typeInfo } from '../lib/categories'
import { addDays, fmtDuration, today, weekStart } from '../lib/dates'
import { PeriodSwitch, historyStart, perLabel, periodMinutes, recentLabel, recentRange, usePeriod } from '../lib/period'
import { go } from '../lib/router'
import { useStore } from '../lib/store'
import { TypeList } from './ClimbingView'
import { SessionCard } from '../components/SessionCard'
import { CategoryToggles, useHidden } from '../lib/hidden'

// Bereich "Mobilität & Physio": Mobilität, Dehnen, Verletzungsprävention, Physio, Verletzungen & Reha.
export function HealthView({ tab = 'uebersicht' }: { tab?: string }) {
  const { sessions, ensureRange, config } = useStore()
  const [period, setPeriod] = usePeriod()
  useEffect(() => {
    const h = historyStart(period)
    ensureRange(h < addDays(today(), -365) ? h : addDays(today(), -365), addDays(today(), 60))
  }, [ensureRange, period])
  const list = useMemo(() => sessions.filter((s) => s.section === 'health'), [sessions])
  // Stellen, die die App verfolgt, für die es aber noch keinen eigenen Eintrag gibt
  const loose = trackedParts(config).filter((p) => !activeInjuries(config).some((i) => i.part === p))
  const cur = HEALTH_TABS.find((t) => t.key === (tab === 'knie' ? 'reha' : tab)) ?? HEALTH_TABS[0]

  return (
    <div className="page">
      <SectionNav section="health" tab={cur.key} />
      <PeriodSwitch value={period} onChange={setPeriod} />
      {cur.type === 'rehab' && <InjuryList />}
      {cur.type ? (
        <TypeList period={period} type={cur.type} list={list.filter((s) => s.type === cur.type && !isHabit(s))}>
          {cur.type === 'rehab' && (
            <>
              {loose.map((p) => (
                <PartCharts key={p} part={p} />
              ))}
              {loose.length > 0 && <ExerciseProgress sessions={sessions.filter((s) => s.section === 'health')} title="Übungen" />}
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
