import { typeInfo } from '../lib/categories'
import { downPattern, metres, MIN_TOURS } from '../lib/descent'
import { addDays, fmtDuration, shortDate, today, weekStart } from '../lib/dates'
import { isLegPart, limitFor, loadRows, painLabel, REACTION_LABEL, reactionOf } from '../lib/injuries'
import { limitsOf } from '../lib/readiness'
import { useStore } from '../lib/store'
import type { BodyPart, Reaction } from '../lib/types'
import { DateLines, StackedBars } from './Charts'

const COLOR: Record<keyof Reaction, string> = { during: '#f59e0b', h1: '#f472b6', next: '#60a5fa' }

/** Schmerz über die Zeit und welche Dauer pro Sportart die Stelle verträgt. */
export function PartCharts({ part, days = 84 }: { part: BodyPart; days?: number }) {
  const { sessions, checks, config } = useStore()
  const from = addDays(today(), 1 - days)
  const done = sessions.filter((s) => s.status === 'done' && s.date >= from && s.pain)
  const daily = Object.entries(checks)
    .flatMap(([date, c]) => (date >= from && c[part] !== undefined ? [{ date, value: c[part]! }] : []))
    .sort((a, b) => a.date.localeCompare(b.date))
  const series = [
    { key: 'check', label: 'Tages-Check', color: '#94a3b8', points: daily },
    ...(Object.keys(COLOR) as (keyof Reaction)[]).map((k) => ({
      key: k,
      label: REACTION_LABEL[k],
      color: COLOR[k],
      points: done.flatMap((s) => {
        const value = reactionOf(s.pain, part)[k]
        return value === undefined ? [] : [{ date: s.date, value }]
      }).sort((a, b) => a.date.localeCompare(b.date)),
    })),
  ]
  const limit = limitFor(part, limitsOf(config))
  const rows = loadRows(sessions, checks, part, limit, addDays(today(), -182))
  return (
    <>
      <section>
        <h3>Schmerz {painLabel(part)} (0–10)</h3>
        {series.some((s) => s.points.length) ? (
          <DateLines series={series} unit="/10" min={0} max={10} digits={0} />
        ) : (
          <p className="muted">Noch keine Angaben. Die App fragt auf „Heute“ im Tages-Check und nach Einheiten, die diese Stelle belasten.</p>
        )}
        <p className="hint">Startwert zum Steuern: höchstens 2/10 während der Einheit und am nächsten Morgen wieder wie vorher. Gleiche das mit deiner Physio ab.</p>
      </section>
      <section>
        <h3>Wie viel verträgt die Stelle?</h3>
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
          <p className="muted">Noch keine Angaben nach belastenden Einheiten.</p>
        )}
        <p className="hint">
          Letztes halbes Jahr. Reaktion = ab {limit}/10 während der Einheit, danach oder am nächsten Morgen. Der Tages-Check vom Folgetag zählt mit. Ab etwa fünf Einheiten pro Sport siehst du ein Muster.
        </p>
      </section>
      {isLegPart(part) && <Descents part={part} limit={limit} />}
      {isLegPart(part) && <RunWeeks />}
    </>
  )
}

const START = { up: 'im Aufstieg', down: 'bergab', after: 'erst danach' }
/** Meter bergab neben dem Schmerz, und ab fünf Touren das Muster dazu. */
function Descents({ part, limit }: { part: BodyPart; limit: number }) {
  const { sessions, checks } = useStore()
  const p = downPattern(sessions, checks, part, limit, addDays(today(), -182))
  if (!p.n) return null
  const known = (Object.keys(START) as (keyof typeof START)[]).filter((k) => p.starts[k]).map((k) => `${p.starts[k]}× ${START[k]}`)
  return (
    <section>
      <h3>Bergab und Schmerz</h3>
      <p>
        {p.n < MIN_TOURS
          ? `Erst ${p.n} von ${MIN_TOURS} Touren mit Höhenmetern und Schmerzangabe. Danach siehst du hier, ab wie vielen Metern bergab die Stelle reagiert.`
          : p.react === undefined
            ? `Bisher keine Reaktion, auch nicht bei ${metres(p.calm!)} bergab.`
            : `Reaktion bisher ab ${metres(p.react)} bergab${p.calm !== undefined ? `, ruhig bis ${metres(p.calm)}` : ''}.`}
        {p.n >= MIN_TOURS && p.calm !== undefined && p.react !== undefined && p.calm > p.react && ' Beides überschneidet sich: Die Meter allein erklären es nicht.'}
        {known.length > 0 && ` Beginn: ${known.join(', ')}.`}
      </p>
      <table className="results levels">
        <thead>
          <tr>
            <th>Tour</th>
            <th>Bergab</th>
            <th>Schmerz</th>
          </tr>
        </thead>
        <tbody>
          {p.rows.slice(0, 8).map((r) => (
            <tr key={r.s.id}>
              <td>
                {typeInfo(r.s.type).icon} {shortDate(r.s.date)}
              </td>
              <td>{metres(r.down)}</td>
              <td>{r.pain}/10</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

function RunWeeks() {
  const { sessions } = useStore()
  const w0 = weekStart(today())
  const weeks = Array.from({ length: 12 }, (_, i) => addDays(w0, -7 * (11 - i)))
  const km = weeks.map((w) => sessions.filter((s) => s.type === 'run' && s.status === 'done' && weekStart(s.date) === w).reduce((a, s) => a + (s.endurance?.distanceKm ?? 0), 0))
  if (!km.some(Boolean)) return null
  return (
    <section>
      <h3>Laufkilometer pro Woche</h3>
      <StackedBars unit="n" yLabel="km" rows={weeks.map((w, i) => ({ label: shortDate(w), values: { run: km[i] } }))} series={[{ key: 'run', label: 'Laufen', color: typeInfo('run').color }]} legend={false} />
    </section>
  )
}
