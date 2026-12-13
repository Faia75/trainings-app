import { useState } from 'react'
import { fmtSec } from '../lib/dates'
import type { Session } from '../lib/types'

// Runden einer Ausdauereinheit: Balken (Breite = Dauer, Höhe = Watt bzw. Tempo, Farbe = Puls) + Tabelle.

const PACE_SPORTS = new Set(['run', 'hike', 'xcski'])

export function hrColor(hr?: number, max = 195) {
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
  const [sel, setSel] = useState<number | null>(null)
  // Höhe: Watt, sonst Geschwindigkeit (Achse zeigt bei Laufen die Pace)
  const metric = (l: (typeof laps)[number]) => (hasW ? (l.avgW ?? 0) : l.sec > 0 ? l.distM / l.sec : 0)
  const vals = laps.map(metric).filter((v) => v > 0)
  const max = Math.max(...vals, 1)
  const lo = hasW ? 0 : Math.min(...vals) * 0.7
  const total = laps.reduce((a, l) => a + l.sec, 0)
  const W = 340
  const H = 150
  const pad = { l: 44, r: 6, t: 8, b: 30 }
  const iw = W - pad.l - pad.r
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - (v - lo) / (max * 1.05 - lo))
  const fmtY = (v: number) => (hasW ? `${Math.round(v)}` : usePace ? fmtSec(1000 / v).replace(' s', '') : `${(v * 3.6).toFixed(0)}`)
  const yLabel = hasW ? 'Leistung (W)' : usePace ? 'Pace (min/km)' : 'Tempo (km/h)'
  const ticks = [lo + (max * 1.05 - lo) * 0.15, lo + (max * 1.05 - lo) * 0.55, lo + (max * 1.05 - lo) * 0.95]
  const totalMin = total / 60
  const xt = [0, 0.25, 0.5, 0.75, 1].map((f) => f * totalMin)
  let x = pad.l
  const l0 = sel !== null ? laps[sel] : null
  return (
    <section>
      <h3>Runden</h3>
      <div className="chart">
        <svg viewBox={`0 0 ${W} ${H}`} className="laps-chart">
          <text className="axis-title" transform={`translate(9 ${(H - pad.b + pad.t) / 2}) rotate(-90)`} textAnchor="middle">
            {yLabel}
          </text>
          {ticks.map((t, k) => (
            <g key={k}>
              <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className="grid" />
              <text x={pad.l - 4} y={y(t) + 3} className="axis" textAnchor="end">
                {fmtY(t)}
              </text>
            </g>
          ))}
          {laps.map((l, i) => {
            const w = (l.sec / total) * iw
            const top = metric(l) > 0 ? y(metric(l)) : H - pad.b
            const r = (
              <g key={i} className="bar-hit" opacity={sel !== null && sel !== i ? 0.35 : 1} onClick={() => setSel(sel === i ? null : i)}>
                <rect x={x} y={pad.t} width={w} height={H - pad.t - pad.b} fill="transparent" />
                <rect x={x + 0.5} y={top} width={Math.max(1, w - 1)} height={H - pad.b - top} rx={1.5} fill={hrColor(l.avgHr)} />
              </g>
            )
            x += w
            return r
          })}
          {xt.map((m, k) => (
            <text key={k} x={pad.l + (m / totalMin) * iw} y={H - pad.b + 12} className="axis" textAnchor={k === 0 ? 'start' : k === 4 ? 'end' : 'middle'}>
              {Math.round(m)}
            </text>
          ))}
          <text x={(W + pad.l) / 2} y={H - 3} className="axis-title" textAnchor="middle">
            Zeit (min)
          </text>
        </svg>
        {l0 ? (
          <div className="chart-pick">
            <b>Runde {sel! + 1}</b>
            <span>Zeit {fmtSec(l0.sec)}</span>
            <span>{l0.distM >= 1000 ? `${(l0.distM / 1000).toFixed(2)} km` : `${l0.distM} m`}</span>
            <span>{usePace ? pace(l0.sec, l0.distM) : speed(l0.sec, l0.distM)}</span>
            {l0.avgHr ? <span>Puls {Math.round(l0.avgHr)}</span> : null}
            {l0.avgW ? <span>{l0.avgW} W</span> : null}
          </div>
        ) : (
          <p className="hint">Breite = Dauer, Farbe = Pulszone (Z1 blau … Z5 rot). Runde antippen für Details.</p>
        )}
      </div>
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
            <tr key={i} className={sel === i ? 'sel' : ''} onClick={() => setSel(sel === i ? null : i)}>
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
