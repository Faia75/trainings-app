import { useEffect, useMemo } from 'react'
import { BarChart, StackedBars } from '../components/Charts'
import { BestTable, EfficiencyChart } from '../components/Progress'
import { ZoneCard } from '../components/Zones'
import { SessionCard } from '../components/SessionCard'
import { ENDURANCE_TYPES, typeInfo } from '../lib/categories'
import { addDays, addMonths, dayLabel, fmtDuration, fmtSec, monthKey, monthLabel, shortDate, today } from '../lib/dates'
import { go } from '../lib/router'
import { acwr } from '../lib/stats'
import { ZONES, hrColor, zoneLimits, zoneTimes } from '../lib/zones'
import { PERIOD_LABEL, PeriodSwitch, type Period, historyStart, perLabel, periodMinutes, periodSums, currentLabel, planRange, recentLabel, recentRange, usePeriod } from '../lib/period'
import { useStore } from '../lib/store'
import type { AppConfig, EnduranceType, Session } from '../lib/types'
import { LoadCard } from '../components/LoadCard'
import { SectionNav } from '../components/SectionNav'
import { CategoryToggles, useHidden } from '../lib/hidden'

export function EnduranceView({ sport: sportParam }: { sport?: string }) {
  const { sessions, ensureRange, config } = useStore()
  const sport: EnduranceType | 'all' = sportParam && sportParam !== 'alle' ? (sportParam as EnduranceType) : 'all'
  const [period, setPeriod] = usePeriod()
  useEffect(() => {
    const h = historyStart(period)
    ensureRange(h < addDays(today(), -365) ? h : addDays(today(), -365), addDays(today(), 60))
  }, [ensureRange, period])

  const [hidden, toggle] = useHidden('endurance')
  const section = useMemo(() => sessions.filter((s) => s.section === 'endurance'), [sessions])
  // Ausgeblendete Sportarten nur in der Gesamtübersicht weglassen (Sport-Tabs zeigen immer ihren Sport)
  const all = sport === 'all' ? section.filter((s) => !hidden.has(s.type)) : section
  const list = sport === 'all' ? all : all.filter((s) => s.type === sport)
  const rows = periodMinutes(list, period)

  const rr = recentRange(period)
  const recent = list.filter((s) => s.status === 'done' && s.date >= rr.from && s.date <= rr.to)
  const zoneRows = periodSums(list, period, (s) => Object.fromEntries(zoneTimes(s, config).min.map((m, i) => [ZONES[i].key, m])))
  const mountain = sport === 'skitour' || sport === 'hike'

  const pr = planRange(period)
  const week = all.filter((s) => s.date >= pr.from && s.date <= pr.to)
  const sports = ENDURANCE_TYPES.filter((t) => week.some((s) => s.type === t))
  const used = ENDURANCE_TYPES.filter((t) => section.some((s) => s.type === t))

  return (
    <div className="page">
      <SectionNav section="endurance" tab={sport === 'all' ? 'alle' : sport} sports={used} />

      <PeriodSwitch value={period} onChange={setPeriod} />
      <div className="cols">
      <section>
        <h3>Stunden {perLabel(period)}</h3>
        <StackedBars
          rows={rows.map((r) => ({ label: r.label, values: r.byType as Record<string, number> }))}
          series={[...ENDURANCE_TYPES, 'strength' as const].map((t) => ({ key: t, label: typeInfo(t).label, color: typeInfo(t).color }))}
          xLabel={PERIOD_LABEL[period]}
          legend={sport !== 'all'}
        />
        {sport === 'all' && (
          <CategoryToggles hidden={hidden} onToggle={toggle} items={ENDURANCE_TYPES.map((t) => ({ key: t, label: typeInfo(t).label, color: typeInfo(t).color, has: section.some((s) => s.type === t && s.status === 'done') }))} />
        )}
      </section>

      {(sport === 'run' || sport === 'ride') && <PerfChart key={sport + period} sport={sport} list={list} period={period} config={config} />}

      <section className="grid2">
        <ZoneCard list={recent} config={config} label={recentLabel(period)} />
        <LoadCard title="Belastung Ausdauer" v={acwr(section, today(), () => true, config)} hint="alle Ausdauersportarten" />
      </section>

      {zoneRows.some((r) => Object.values(r.values).some((v) => v > 0)) && (
        <section>
          <h3>Pulszonen {perLabel(period)}</h3>
          <StackedBars rows={zoneRows} series={ZONES.map((z) => ({ key: z.key, label: `${z.label} ${z.name}`, color: z.color }))} xLabel={PERIOD_LABEL[period]} />
        </section>
      )}

      {(sport === 'run' || sport === 'ride') && <EfficiencyChart key={'eff' + sport} sport={sport} list={list} config={config} days={period === 'week' ? 90 : period === 'month' ? 180 : 365} />}
      {sport === 'run' && <BestTable list={list} kind="bestRun" config={config} />}
      {sport === 'ride' && <BestTable list={list} kind="bestW" config={config} />}
      {mountain && <BestTable list={list} kind="bestClimb" config={config} />}
      {mountain && (
        <section>
          <h3>Höhenmeter {perLabel(period)}</h3>
          <StackedBars unit="n" yLabel="hm" xLabel={PERIOD_LABEL[period]} rows={periodSums(list, period, (s) => ({ hm: s.endurance?.elevationM ?? 0 }))} series={[{ key: 'hm', label: 'Höhenmeter', color: typeInfo(sport).color }]} legend={false} />
        </section>
      )}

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
    </div>
  )
}

const sumMin = (l: Session[]) => l.reduce((a, s) => a + (s.durationMin ?? 0), 0)

// ---------- Pace (Laufen) bzw. Watt (Rennrad) pro Aktivität / Monat / Jahr ----------
const timeMin = (s: Session) => s.endurance?.movingTimeMin ?? s.durationMin ?? 0
const fmtPace = (sec: number) => fmtSec(sec).replace(' s', '')

function PerfChart({ sport, list, period, config }: { sport: 'run' | 'ride'; list: Session[]; period: Period; config: AppConfig }) {
  const done = list.filter((s) => s.status === 'done' && (s.endurance?.distanceKm ?? 0) > 0.5 && timeMin(s) > 0)
  // Ohne Leistungsmesser schätzt Strava die Watt: nicht mit gemessenen Werten mischen
  const measured = done.some((s) => s.endurance?.deviceWatts)
  const hasW = sport === 'ride' && done.some((s) => s.endurance?.avgWatts)
  const metric: 'pace' | 'watt' | 'speed' = sport === 'run' ? 'pace' : hasW ? 'watt' : 'speed'
  const valid = done.filter((s) => (metric === 'watt' ? !!s.endurance?.avgWatts && (!measured || !!s.endurance.deviceWatts) : true))
  /** Kennzahl über mehrere Aktivitäten: Pace = Zeit/Distanz, Watt zeitgewichtet. */
  const agg = (l: Session[]): number | null => {
    if (!l.length) return null
    const t = l.reduce((a, s) => a + timeMin(s), 0)
    const d = l.reduce((a, s) => a + (s.endurance?.distanceKm ?? 0), 0)
    if (metric === 'pace') return (t * 60) / d
    if (metric === 'speed') return d / (t / 60)
    return l.reduce((a, s) => a + (s.endurance!.avgWatts ?? 0) * timeMin(s), 0) / t
  }
  const fmt = (v: number) => (metric === 'pace' ? fmtPace(v) : metric === 'watt' ? `${Math.round(v)}` : v.toFixed(1))
  const unit = metric === 'pace' ? '/km' : metric === 'watt' ? 'W' : 'km/h'
  const yLabel = metric === 'pace' ? 'Pace (min/km)' : metric === 'watt' ? 'Ø Leistung (W)' : 'Ø Tempo (km/h)'
  const color = typeInfo(sport).color

  let groups: { key: string; x: string; title: string; items: Session[] }[]
  let xLabel: string
  if (period === 'week') {
    const from = addDays(today(), -12 * 7)
    groups = valid.filter((s) => s.date >= from).map((s) => ({ key: s.id, x: shortDate(s.date), title: s.title, items: [s] }))
    xLabel = 'Aktivität (letzte 12 Wochen)'
  } else if (period === 'month') {
    groups = Array.from({ length: 12 }, (_, i) => {
      const m = addMonths(monthKey(today()), -(11 - i))
      return { key: m, x: monthLabel(m).slice(0, 3), title: monthLabel(m), items: valid.filter((s) => monthKey(s.date) === m) }
    })
    xLabel = 'Monat (Schnitt)'
  } else {
    const ys = [...new Set(valid.map((s) => s.date.slice(0, 4)))].sort().slice(-5)
    groups = ys.map((y) => ({ key: y, x: y, title: y, items: valid.filter((s) => s.date.startsWith(y)) }))
    xLabel = 'Jahr (Schnitt)'
  }
  const single = period === 'week'
  const bars = groups.map((g) => ({
    key: g.key,
    x: g.x,
    value: agg(g.items),
    color: single ? hrColor(g.items[0].endurance?.avgHr, zoneLimits(sport, config)) : color,
  }))
  const all = groups.flatMap((g) => g.items)

  return (
    <section>
      <h3>{metric === 'pace' ? 'Pace' : metric === 'watt' ? 'Leistung' : 'Tempo'}</h3>
      <BarChart
        bars={bars}
        yLabel={yLabel}
        xLabel={xLabel}
        fmt={fmt}
        invert={metric === 'pace'}
        avg={agg(all) ?? undefined}
        detail={(i) => {
          const g = groups[i]
          const v = bars[i].value
          const km = g.items.reduce((a, s) => a + (s.endurance?.distanceKm ?? 0), 0)
          const hrs = g.items.filter((s) => s.endurance?.avgHr)
          const hr = hrs.length ? hrs.reduce((a, s) => a + s.endurance!.avgHr! * timeMin(s), 0) / hrs.reduce((a, s) => a + timeMin(s), 0) : null
          return (
            <div className="card">
              <b>{single ? `${g.title} · ${dayLabel(g.items[0].date)}` : g.title}</b>
              <div className="kv">
                <span>
                  {metric === 'pace' ? 'Pace' : metric === 'watt' ? 'Ø Watt' : 'Tempo'} <b>{v ? `${fmt(v)} ${unit}` : '–'}</b>
                </span>
                <span>
                  Distanz <b>{km.toFixed(1)} km</b>
                </span>
                <span>
                  Zeit <b>{fmtDuration(g.items.reduce((a, s) => a + timeMin(s), 0)) || '–'}</b>
                </span>
                {hr && (
                  <span>
                    Ø Puls <b>{Math.round(hr)}</b>
                  </span>
                )}
                {!single && (
                  <span>
                    Aktivitäten <b>{g.items.length}</b>
                  </span>
                )}
                {single && g.items[0].endurance?.elevationM ? (
                  <span>
                    Höhe <b>{Math.round(g.items[0].endurance.elevationM)} hm</b>
                  </span>
                ) : null}
              </div>
              {single ? (
                <button className="btn small" onClick={() => go(`s/${encodeURIComponent(g.items[0].id)}`)}>
                  Aktivität öffnen ›
                </button>
              ) : (
                g.items
                  .slice(-5)
                  .reverse()
                  .map((s) => <SessionCard key={s.id} s={s} showDate />)
              )}
            </div>
          )
        }}
      />
      {metric === 'watt' && measured && <p className="hint">Nur Fahrten mit Leistungsmesser.</p>}
      {single && <p className="hint">Farbe = Ø Puls-Zone (Z1 blau … Z5 rot). {metric === 'pace' ? 'Höhere Säule = schneller.' : ''}</p>}
    </section>
  )
}
