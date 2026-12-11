import { fmtSec } from '../lib/dates'
import type { Session } from '../lib/types'

// Runden einer Ausdauereinheit: Balken (Breite = Dauer, Höhe = Watt bzw. Tempo, Farbe = Puls) + Tabelle.

const PACE_SPORTS = new Set(['run', 'hike', 'xcski'])

function hrColor(hr?: number, max = 195) {
  if (!hr) return '#64748b'
  const p = hr / max
  if (p < 0.68) return '#60a5fa' // Z1
  if (p < 0.78) return '#22c55e' // Z2
  if (p < 0.85) return '#eab308' // Z3
  if (p < 0.92) return '#f97316' // Z4
  return '#ef4444' // Z5
}

const pace = (sec: number, m: number) => (m > 0 ? fmtSec((sec / m) * 1000).replace(' s', '') + ' /km' : '–')
const speed = (sec: number, m: number) => (sec > 0 ? `${((m / sec) * 3.6).toFixed(1)} km/h` : '–')

export function LapsDetail({ s }: { s: Session }) {
  const laps = s.endurance!.laps!
  const usePace = PACE_SPORTS.has(s.type)
  const hasW = laps.some((l) => l.avgW)
  const metric = (l: (typeof laps)[number]) => (hasW ? (l.avgW ?? 0) : l.sec > 0 ? l.distM / l.sec : 0)
  const max = Math.max(...laps.map(metric), 1)
  const total = laps.reduce((a, l) => a + l.sec, 0)
  const W = 340
  const H = 90
  let x = 0
  return (
    <section>
      <h3>Runden</h3>
      <svg viewBox={`0 0 ${W} ${H}`} className="laps-chart">
        {laps.map((l, i) => {
          const w = (l.sec / total) * W
          const h = (metric(l) / max) * (H - 4)
          const r = (
            <rect key={i} x={x + 0.5} y={H - h} width={Math.max(1, w - 1)} height={h} rx={1.5} fill={hrColor(l.avgHr)}>
              <title>{`Runde ${i + 1}: ${fmtSec(l.sec)}, ${l.avgHr ? Math.round(l.avgHr) + ' bpm' : ''} ${l.avgW ? l.avgW + ' W' : ''}`}</title>
            </rect>
          )
          x += w
          return r
        })}
      </svg>
      <p className="hint">
        Breite = Dauer, Höhe = {hasW ? 'Watt' : 'Tempo'}, Farbe = Pulszone (Z1 blau … Z5 rot)
      </p>
      <table className="results laps">
        <thead>
          <tr>
            <th>#</th>
            <th>Zeit</th>
            <th>Distanz</th>
            <th>{usePace ? 'Pace' : 'Tempo'}</th>
            <th>Puls</th>
            {hasW && <th>Watt</th>}
          </tr>
        </thead>
        <tbody>
          {laps.map((l, i) => (
            <tr key={i}>
              <td>
                <i className="zone" style={{ background: hrColor(l.avgHr) }} />
                {i + 1}
              </td>
              <td>{fmtSec(l.sec)}</td>
              <td>{l.distM >= 1000 ? `${(l.distM / 1000).toFixed(2)} km` : `${l.distM} m`}</td>
              <td>{usePace ? pace(l.sec, l.distM) : speed(l.sec, l.distM)}</td>
              <td>{l.avgHr ? Math.round(l.avgHr) : '–'}</td>
              {hasW && <td>{l.avgW ?? '–'}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
