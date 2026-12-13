import { useState, type ReactNode } from 'react'
import { shortDate } from '../lib/dates'

export interface Series {
  key: string
  label: string
  color: string
}

/** Gestapelte Säulen (z.B. Stunden pro Woche und Sportart). values in Minuten. Antippen zeigt die Aufteilung. */
export function StackedBars({
  rows,
  series,
  unit = 'h',
  xLabel,
}: {
  rows: { label: string; values: Record<string, number> }[]
  series: Series[]
  unit?: 'h' | 'n'
  xLabel?: string
}) {
  const [sel, setSel] = useState<number | null>(null)
  const W = 340
  const H = 170
  const pad = { l: 34, r: 6, t: 10, b: 32 }
  const conv = (v: number) => (unit === 'h' ? v / 60 : v)
  const max = Math.max(1, ...rows.map((r) => conv(Object.values(r.values).reduce((a, b) => a + b, 0))))
  const niceMax = Math.ceil(max)
  const bw = (W - pad.l - pad.r) / rows.length
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / niceMax)
  const ticks = [0, niceMax / 2, niceMax]
  const fmt = (v: number) => (unit === 'h' ? `${Math.round(v * 10) / 10} h` : String(Math.round(v)))
  const r = sel !== null ? rows[sel] : undefined
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img">
        <text className="axis-title" transform={`translate(9 ${(H - pad.b + pad.t) / 2}) rotate(-90)`} textAnchor="middle">
          {unit === 'h' ? 'Stunden' : 'Anzahl'}
        </text>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className="grid" />
            <text x={pad.l - 4} y={y(t) + 3} className="axis" textAnchor="end">
              {Math.round(t * 10) / 10}
            </text>
          </g>
        ))}
        {rows.map((r, i) => {
          let acc = 0
          const x = pad.l + i * bw + bw * 0.15
          const dim = sel !== null && sel !== i
          return (
            <g key={r.label} className="bar-hit" opacity={dim ? 0.35 : 1} onClick={() => setSel(sel === i ? null : i)}>
              <rect x={pad.l + i * bw} y={pad.t} width={bw} height={H - pad.t - pad.b} fill="transparent" />
              {series.map((s) => {
                const v = conv(r.values[s.key] ?? 0)
                if (!v) return null
                const y1 = y(acc + v)
                const y0 = y(acc)
                acc += v
                return <rect key={s.key} x={x} width={bw * 0.7} y={y1} height={Math.max(0, y0 - y1 - 1)} rx={2} fill={s.color} />
              })}
              {(i % Math.ceil(rows.length / 6) === 0 || i === rows.length - 1 || i === sel) && (
                <text x={x + bw * 0.35} y={H - pad.b + 12} className={`axis ${i === sel ? 'on' : ''}`} textAnchor="middle">
                  {r.label}
                </text>
              )}
            </g>
          )
        })}
        {xLabel && (
          <text x={(W + pad.l) / 2} y={H - 3} className="axis-title" textAnchor="middle">
            {xLabel}
          </text>
        )}
      </svg>
      {r ? (
        <div className="chart-pick">
          <b>
            {r.label}: {fmt(conv(Object.values(r.values).reduce((a, b) => a + b, 0)))}
          </b>
          {series
            .filter((s) => r.values[s.key])
            .map((s) => (
              <span key={s.key}>
                <i style={{ background: s.color }} />
                {s.label} {fmt(conv(r.values[s.key]))}
              </span>
            ))}
        </div>
      ) : (
        <Legend series={series.filter((s) => rows.some((r) => r.values[s.key]))} />
      )}
    </div>
  )
}

export interface Bar {
  key: string
  x: string // Beschriftung x-Achse
  value: number | null
  color: string
}

/**
 * Säulen mit beschrifteten Achsen; Antippen wählt eine Säule aus (onSelect), darunter erscheint children(index).
 * invert: kleinere Werte sind besser (Pace) -> höhere Säule = kleinerer Wert.
 */
export function BarChart({
  bars,
  yLabel,
  xLabel,
  fmt,
  invert,
  avg,
  detail,
}: {
  bars: Bar[]
  yLabel: string
  xLabel: string
  fmt: (v: number) => string
  invert?: boolean
  avg?: number
  detail?: (i: number) => ReactNode
}) {
  const [sel, setSel] = useState<number | null>(null)
  const vals = bars.map((b) => b.value).filter((v): v is number => v !== null && v > 0)
  if (!vals.length) return <p className="muted">Keine Daten in diesem Zeitraum.</p>
  const W = 340
  const H = 180
  const pad = { l: 44, r: 6, t: 10, b: 32 }
  // Höhe: bei invert (Pace) über den Kehrwert, damit schneller = höher
  const h = (v: number) => (invert ? 1 / v : v)
  const hs = vals.map(h)
  const span = Math.max(...hs) - Math.min(...hs) || Math.max(...hs) * 0.1
  const lo = Math.max(0, Math.min(...hs) - span * 0.6)
  const hi = Math.max(...hs) + span * 0.15
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - (h(v) - lo) / (hi - lo))
  const tickH = [lo + (hi - lo) * 0.1, lo + (hi - lo) * 0.5, lo + (hi - lo) * 0.9]
  const ticks = tickH.map((t) => (invert ? 1 / t : t))
  const bw = (W - pad.l - pad.r) / bars.length
  const step = Math.ceil(bars.length / 6)
  const i0 = sel !== null && sel < bars.length ? sel : null
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img">
        <text className="axis-title" transform={`translate(9 ${(H - pad.b + pad.t) / 2}) rotate(-90)`} textAnchor="middle">
          {yLabel}
        </text>
        {ticks.map((t, k) => (
          <g key={k}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className="grid" />
            <text x={pad.l - 4} y={y(t) + 3} className="axis" textAnchor="end">
              {fmt(t)}
            </text>
          </g>
        ))}
        {bars.map((b, i) => {
          const x = pad.l + i * bw + bw * 0.15
          const top = b.value ? y(b.value) : H - pad.b
          return (
            <g key={b.key} className="bar-hit" opacity={i0 !== null && i0 !== i ? 0.35 : 1} onClick={() => setSel(i0 === i ? null : i)}>
              <rect x={pad.l + i * bw} y={pad.t} width={bw} height={H - pad.t - pad.b} fill="transparent" />
              {b.value ? <rect x={x} y={top} width={Math.max(2, bw * 0.7)} height={H - pad.b - top} rx={2} fill={b.color} /> : null}
              {(i % step === 0 || i === bars.length - 1 || i === i0) && (
                <text x={x + bw * 0.35} y={H - pad.b + 12} className={`axis ${i === i0 ? 'on' : ''}`} textAnchor="middle">
                  {b.x}
                </text>
              )}
            </g>
          )
        })}
        {avg ? (
          <g>
            <line x1={pad.l} x2={W - pad.r} y1={y(avg)} y2={y(avg)} className="avg-line" />
            <text x={W - pad.r} y={y(avg) - 3} className="axis avg" textAnchor="end">
              Ø {fmt(avg)}
            </text>
          </g>
        ) : null}
        <text x={(W + pad.l) / 2} y={H - 3} className="axis-title" textAnchor="middle">
          {xLabel}
        </text>
      </svg>
      {i0 !== null && detail ? <div className="chart-detail">{detail(i0)}</div> : <p className="hint">Säule antippen für Details.</p>}
    </div>
  )
}

export function Legend({ series }: { series: Series[] }) {
  return (
    <div className="legend">
      {series.map((s) => (
        <span key={s.key}>
          <i style={{ background: s.color }} />
          {s.label}
        </span>
      ))}
    </div>
  )
}

/** Einfaches Liniendiagramm über Datum (z.B. Maximalkraft-Verlauf). */
export function LineChart({
  points,
  color = 'var(--accent)',
  unit = 'kg',
}: {
  points: { date: string; value: number }[]
  color?: string
  unit?: string
}) {
  if (points.length === 0) return <p className="muted">Noch keine Messwerte.</p>
  const W = 340
  const H = 140
  const pad = { l: 30, r: 8, t: 10, b: 20 }
  const vals = points.map((p) => p.value)
  const lo = Math.floor(Math.min(...vals) * 0.95)
  const hi = Math.ceil(Math.max(...vals) * 1.05) || 1
  const x = (i: number) => pad.l + (points.length === 1 ? 0.5 : i / (points.length - 1)) * (W - pad.l - pad.r)
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - (v - lo) / (hi - lo || 1))
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.value)}`).join(' ')
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`}>
        {[lo, (lo + hi) / 2, hi].map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className="grid" />
            <text x={pad.l - 4} y={y(t) + 3} className="axis" textAnchor="end">
              {Math.round(t)}
            </text>
          </g>
        ))}
        <path d={d} fill="none" stroke={color} strokeWidth={2} />
        {points.map((p, i) => (
          <circle key={i} cx={x(i)} cy={y(p.value)} r={3} fill={color}>
            <title>{`${shortDate(p.date)}: ${p.value.toFixed(1)} ${unit}`}</title>
          </circle>
        ))}
        <text x={pad.l} y={H - 6} className="axis">
          {shortDate(points[0].date)}
        </text>
        <text x={W - pad.r} y={H - 6} className="axis" textAnchor="end">
          {shortDate(points[points.length - 1].date)}
        </text>
      </svg>
    </div>
  )
}

/** Kraftkurve einer Wiederholung (10 Hz). */
export function ForceCurve({ curve, target, height = 60 }: { curve: number[]; target?: number; height?: number }) {
  const W = 200
  const H = height
  const max = Math.max(1, target ?? 0, ...curve) * 1.1
  const d = curve.map((v, i) => `${i ? 'L' : 'M'}${(i / Math.max(1, curve.length - 1)) * W},${H - (v / max) * H}`).join(' ')
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="curve" preserveAspectRatio="none">
      {target ? <line x1={0} x2={W} y1={H - (target / max) * H} y2={H - (target / max) * H} className="target" /> : null}
      <path d={d} fill="none" stroke="var(--finger)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

/** Horizontale Anteilsleiste (z.B. locker vs. hart). */
export function SplitBar({ parts }: { parts: { label: string; value: number; color: string }[] }) {
  const total = parts.reduce((a, p) => a + p.value, 0)
  if (!total) return <p className="muted">Keine Daten.</p>
  return (
    <div>
      <div className="splitbar">
        {parts.map((p) =>
          p.value ? <div key={p.label} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} title={p.label} /> : null,
        )}
      </div>
      <div className="legend">
        {parts.map((p) => (
          <span key={p.label}>
            <i style={{ background: p.color }} />
            {p.label} {Math.round((p.value / total) * 100)}%
          </span>
        ))}
      </div>
    </div>
  )
}
