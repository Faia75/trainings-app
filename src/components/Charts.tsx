import { ink } from '../lib/theme'
import { cleanCurve } from '../lib/forceCurve'
import { useState, type ReactNode } from 'react'
import { shortDate } from '../lib/dates'

export interface Series {
  key: string
  label: string
  color: string
}

/** Gestapelte Säulen (z.B. Stunden pro Woche und Sportart). values in Minuten. Antippen zeigt die Aufteilung. */
/** Höchstens 5 Beschriftungen, vom letzten Balken aus gezählt. Neben dem gewählten Balken bleibt Platz. */
function labelled(i: number, n: number, sel: number | null) {
  if (i === sel) return true
  const step = Math.ceil(n / 5)
  return (n - 1 - i) % step === 0 && (sel === null || Math.abs(i - sel) >= step)
}

export function StackedBars({
  rows,
  series,
  unit = 'h',
  xLabel,
  yLabel,
  legend = true,
}: {
  rows: { label: string; values: Record<string, number> }[]
  series: Series[]
  unit?: 'h' | 'n'
  xLabel?: string
  yLabel?: string
  legend?: boolean
}) {
  const [sel, setSel] = useState<number | null>(null)
  const W = 340
  const H = 170
  const conv = (v: number) => (unit === 'h' ? v / 60 : v)
  const max = Math.max(1, ...rows.map((r) => conv(Object.values(r.values).reduce((a, b) => a + b, 0))))
  const pad = { l: max >= 1000 ? 54 : 44, r: 6, t: 10, b: 32 }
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
          {yLabel ?? (unit === 'h' ? 'Stunden' : 'Anzahl')}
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
                return <rect key={s.key} x={x} width={bw * 0.7} y={y1} height={Math.max(0, y0 - y1 - 1)} rx={2} fill={ink(s.color)} />
              })}
              {labelled(i, rows.length, sel) && (
                <text x={Math.min(x + bw * 0.35, W - 15)} y={H - pad.b + 12} className={`axis ${i === sel ? 'on' : ''}`} textAnchor="middle">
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
                <i style={{ background: ink(s.color) }} />
                {s.label} {fmt(conv(r.values[s.key]))}
              </span>
            ))}
        </div>
      ) : (
        legend && <Legend series={series.filter((s) => rows.some((r) => r.values[s.key]))} />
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
  const pad = { l: 52, r: 6, t: 10, b: 32 }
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
              {b.value ? <rect x={x} y={top} width={Math.max(2, bw * 0.7)} height={H - pad.b - top} rx={2} fill={ink(b.color)} /> : null}
              {labelled(i, bars.length, i0) && (
                <text x={Math.min(x + bw * 0.35, W - 15)} y={H - pad.b + 12} className={`axis ${i === i0 ? 'on' : ''}`} textAnchor="middle">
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
          <i style={{ background: ink(s.color) }} />
          {s.label}
        </span>
      ))}
    </div>
  )
}

export interface LineSeries {
  key: string
  label: string
  color: string
  points: { date: string; value: number }[]
}

/** Linien über der Zeit (Datum massstäblich), z.B. Maximalkraft links/rechts oder Schmerz. */
export function DateLines({ series, unit, min, max, digits = 1 }: { series: LineSeries[]; unit: string; min?: number; max?: number; digits?: number }) {
  const all = series.flatMap((s) => s.points)
  if (!all.length) return <p className="muted">Noch keine Messwerte.</p>
  const W = 340
  const H = 160
  const pad = { l: 30, r: 34, t: 10, b: 20 }
  const vals = all.map((p) => p.value)
  const lo = min ?? Math.floor(Math.min(...vals) * 0.95)
  const hi = max ?? (Math.ceil(Math.max(...vals) * 1.05) || 1)
  const t = (d: string) => Date.parse(d)
  const t0 = Math.min(...all.map((p) => t(p.date)))
  const t1 = Math.max(...all.map((p) => t(p.date)))
  const x = (d: string) => pad.l + (t1 === t0 ? 0.5 : (t(d) - t0) / (t1 - t0)) * (W - pad.l - pad.r)
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - (v - lo) / (hi - lo || 1))
  const iso = (ms: number) => shortDate(new Date(ms).toISOString().slice(0, 10))
  const shown = series.filter((s) => s.points.length)
  // Werte am Linienende beschriften, ohne dass sie sich überdecken
  const ends = shown.map((s) => ({ s, v: s.points[s.points.length - 1], y: y(s.points[s.points.length - 1].value) })).sort((a, b) => a.y - b.y)
  for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 13)
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={shown.map((s) => `${s.label}: zuletzt ${s.points[s.points.length - 1].value} ${unit}`).join(', ')}>
        {[lo, (lo + hi) / 2, hi].map((v) => (
          <g key={v}>
            <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} className="grid" />
            <text x={pad.l - 4} y={y(v) + 3} className="axis" textAnchor="end">
              {Math.round(v * 10) / 10}
            </text>
          </g>
        ))}
        {shown.map((s) => (
          <g key={s.key}>
            <path d={s.points.map((p, i) => `${i ? 'L' : 'M'}${x(p.date)},${y(p.value)}`).join(' ')} fill="none" stroke={ink(s.color)} strokeWidth={2} />
            {s.points.map((p, i) => (
              <circle key={i} cx={x(p.date)} cy={y(p.value)} r={4} fill={ink(s.color)} stroke="var(--bg)" strokeWidth={1.5}>
                <title>{`${s.label}, ${shortDate(p.date)}: ${p.value.toFixed(digits)} ${unit}`}</title>
              </circle>
            ))}
          </g>
        ))}
        {ends.map((e) => (
          <text key={e.s.key} x={x(e.v.date) + 7} y={e.y + 3} className="axis on">
            {e.v.value.toFixed(digits)}
          </text>
        ))}
        <text x={t1 === t0 ? (W + pad.l - pad.r) / 2 : pad.l} y={H - 6} className="axis" textAnchor={t1 === t0 ? 'middle' : 'start'}>
          {iso(t0)}
        </text>
        {t1 !== t0 && (
          <text x={W - pad.r} y={H - 6} className="axis" textAnchor="end">
            {iso(t1)}
          </text>
        )}
      </svg>
      <Legend series={shown} />
    </div>
  )
}

/** Kraftkurve einer Wiederholung (10 Hz). */
export function ForceCurve({ curve: raw, target, height = 60 }: { curve: number[]; target?: number; height?: number }) {
  const curve = cleanCurve(raw) // alte Kurven enthalten noch 0-Lücken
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
          p.value ? <div key={p.label} style={{ width: `${(p.value / total) * 100}%`, background: ink(p.color) }} title={p.label} /> : null,
        )}
      </div>
      <div className="legend">
        {parts.map((p) => (
          <span key={p.label}>
            <i style={{ background: ink(p.color) }} />
            {p.label} {Math.round((p.value / total) * 100)}%
          </span>
        ))}
      </div>
    </div>
  )
}

/** CF-Test: Kraftverlauf über alle Wiederholungen (7 s Zug / 3 s Pause) mit CF-Linie und Fläche darüber (W′). */
export function CfChart({
  reps,
  hangSec,
  restSec,
  cf,
  mvc,
  color = 'var(--finger)',
}: {
  reps: { curve?: number[]; avgKg: number }[]
  hangSec: number
  restSec: number
  cf: number
  mvc?: number
  color?: string
}) {
  const W = 320
  const H = 150
  const L = 26 // Platz für Achse
  const B = 16
  const period = hangSec + restSec
  const total = reps.length * period
  const curves = reps.map((r) => cleanCurve(r.curve ?? []))
  const top = Math.max(cf * 1.2, mvc ?? 0, ...curves.flat()) * 1.08
  const x = (sec: number) => L + (sec / total) * (W - L - 4)
  const y = (kg: number) => H - B - (kg / top) * (H - B - 6)
  // durchgehender Pfad: Kurven an ihren Zeitpunkten, dazwischen 0
  let d = ''
  curves.forEach((c, i) => {
    const t0 = i * period
    if (!c.length) return
    d += `M${x(t0)},${y(0)} ` + c.map((v, j) => `L${x(t0 + j / 10)},${y(v)}`).join(' ') + ` L${x(t0 + c.length / 10)},${y(0)} `
  })
  const ticks: number[] = []
  const step = top > 60 ? 20 : 10
  for (let k = step; k < top; k += step) ticks.push(k)
  const id = `cfclip-${Math.round(cf * 10)}-${reps.length}`
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="cf-chart" style={{ width: '100%', height: 'auto', display: 'block' }}>
      <defs>
        <clipPath id={id}>
          <rect x={0} y={0} width={W} height={y(cf)} />
        </clipPath>
      </defs>
      {ticks.map((k) => (
        <g key={k}>
          <line x1={L} x2={W} y1={y(k)} y2={y(k)} stroke="var(--line)" />
          <text x={L - 4} y={y(k) + 3} textAnchor="end" fontSize={8} fill="var(--muted)">
            {k}
          </text>
        </g>
      ))}
      <line x1={L} x2={W} y1={y(0)} y2={y(0)} stroke="var(--muted)" />
      {/* Fläche über CF = W′ */}
      <path d={d} fill="#f59e0b" opacity={0.45} clipPath={`url(#${id})`} />
      <path d={d} fill="none" stroke={color} strokeWidth={1.3} />
      {reps.map((r, i) =>
        r.avgKg > 0 ? <circle key={i} cx={x(i * period + hangSec / 2)} cy={y(r.avgKg)} r={1.8} fill="var(--text)" /> : null,
      )}
      {mvc ? (
        <g>
          <line x1={L} x2={W} y1={y(mvc)} y2={y(mvc)} stroke="var(--muted)" strokeDasharray="2 3" />
          <text x={W - 2} y={y(mvc) - 3} textAnchor="end" fontSize={8} fill="var(--muted)" stroke="var(--bg)" strokeWidth={3} paintOrder="stroke">
            MVC {mvc.toFixed(1)}
          </text>
        </g>
      ) : null}
      <line x1={L} x2={W} y1={y(cf)} y2={y(cf)} stroke="var(--ok)" strokeWidth={1.5} strokeDasharray="5 3" />
      <text x={W - 2} y={y(cf) - 3} textAnchor="end" fontSize={9} fontWeight={700} fill="var(--ok)" stroke="var(--bg)" strokeWidth={3} paintOrder="stroke">
        CF {cf.toFixed(1)} kg
      </text>
      {[0, 60, 120, 180, 240].filter((s) => s <= total).map((s) => (
        <text key={s} x={x(s)} y={H - 4} textAnchor={s === 0 ? 'start' : x(s) > W - 20 ? 'end' : 'middle'} fontSize={8} fill="var(--muted)">
          {s / 60} min
        </text>
      ))}
    </svg>
  )
}
