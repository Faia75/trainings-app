import { useState } from 'react'
import { addDays, fmtSec, monthLabel, shortDate, today } from '../lib/dates'
import { bests, efficiency, ftpOf, type Best, type BestKind } from '../lib/perf'
import { go } from '../lib/router'
import type { AppConfig, Session } from '../lib/types'

const clock = (sec: number) => (sec >= 3600 ? `${Math.floor(sec / 3600)}:${String(Math.floor((sec % 3600) / 60)).padStart(2, '0')}:${String(Math.round(sec % 60)).padStart(2, '0')}` : fmtSec(sec))
const pace = (sec: number) => fmtSec(sec).replace(' s', '')

/** Tempo bzw. Watt bei gleichem Puls: Punkte je Einheit, Linie = Schnitt der letzten 6 Wochen. */
export function EfficiencyChart({ list, sport, config, days }: { list: Session[]; sport: 'run' | 'ride'; config: AppConfig; days: number }) {
  const [sel, setSel] = useState<number | null>(null)
  const from = addDays(today(), -days)
  const { ref, points: all } = efficiency(list, sport, config)
  const pts = all.filter((p) => p.date >= from)
  const run = sport === 'run'
  const title = run ? `Pace bei Puls ${ref}` : `Watt bei Puls ${ref}`
  if (pts.length < 3)
    return (
      <section>
        <h3>{title}</h3>
        <p className="muted">
          Dafür braucht es mindestens 3 gleichmässige Einheiten im gewählten Zeitraum: {run ? 'flache Läufe ab 25 min' : 'Fahrten ab 45 min mit Leistungsmesser'} mit Puls nahe {ref}.
        </p>
      </section>
    )
  const W = 340
  const H = 170
  const pad = { l: 36, r: 34, t: 12, b: 20 }
  // Oben ist immer besser: bei der Pace die kleinere Zahl
  const v = (n: number) => (run ? -n : n)
  const vals = pts.map((p) => v(p.value))
  const span = Math.max(...vals) - Math.min(...vals) || 10
  const lo = Math.min(...vals) - span * 0.1
  const hi = Math.max(...vals) + span * 0.1
  const t0 = Date.parse(pts[0].date)
  const t1 = Date.parse(pts[pts.length - 1].date)
  const x = (d: string) => pad.l + (t1 === t0 ? 0.5 : (Date.parse(d) - t0) / (t1 - t0)) * (W - pad.l - pad.r)
  const y = (n: number) => pad.t + (H - pad.t - pad.b) * (1 - (v(n) - lo) / (hi - lo))
  const mean = pts.map((p) => {
    const w = all.filter((q) => q.date <= p.date && q.date > addDays(p.date, -42))
    return { date: p.date, value: w.reduce((a, q) => a + q.value, 0) / w.length }
  })
  const fmt = (n: number) => (run ? pace(n) : `${Math.round(n)}`)
  const first = mean[Math.min(2, mean.length - 1)]
  const last = mean[mean.length - 1]
  const change = run ? first.value - last.value : last.value - first.value
  const small = Math.abs(change) < (run ? 5 : 4)
  const recent = all.filter((p) => p.date > addDays(today(), -42)).length
  const color = run ? '#84cc16' : '#06b6d4'
  const p0 = sel !== null ? pts[sel] : null
  return (
    <section>
      <h3>{title}</h3>
      <div className="chart">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}: zuletzt ${fmt(last.value)}`}>
          {[0.1, 0.5, 0.9].map((f) => {
            const n = v(lo + (hi - lo) * f)
            return (
              <g key={f}>
                <line x1={pad.l} x2={W - pad.r} y1={y(n)} y2={y(n)} className="grid" />
                <text x={pad.l - 4} y={y(n) + 3} className="axis" textAnchor="end">
                  {fmt(n)}
                </text>
              </g>
            )
          })}
          <path d={mean.map((m, i) => `${i && m.date <= addDays(mean[i - 1].date, 42) ? 'L' : 'M'}${x(m.date).toFixed(1)},${y(m.value).toFixed(1)}`).join(' ')} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" />
          {pts.map((p, i) => (
            <g key={p.s.id} className="bar-hit" onClick={() => setSel(sel === i ? null : i)}>
              <circle cx={x(p.date)} cy={y(p.value)} r={10} fill="transparent" />
              <circle cx={x(p.date)} cy={y(p.value)} r={sel === i ? 5 : 3} fill={color} opacity={sel === i ? 1 : 0.5} />
            </g>
          ))}
          <text x={W - pad.r + 4} y={y(last.value) + 3} className="axis on">
            {fmt(last.value)}
          </text>
          <text x={pad.l} y={H - 6} className="axis">
            {shortDate(pts[0].date)}
          </text>
          <text x={W - pad.r} y={H - 6} className="axis" textAnchor="end">
            {shortDate(pts[pts.length - 1].date)}
          </text>
        </svg>
        {p0 && (
          <button className="btn small" onClick={() => go(`s/${encodeURIComponent(p0.s.id)}`)}>
            {shortDate(p0.date)} · {p0.s.title}: {fmt(p0.value)} {run ? '/km' : 'W'} ›
          </button>
        )}
      </div>
      <p className="form-state">
        <b>
          {recent < 3
            ? 'Zu wenig vergleichbare Einheiten in den letzten 6 Wochen für einen Trend.'
            : small
              ? `Etwa gleich wie im ${monthName(first.date)}.`
              : `${change > 0 ? 'Besser' : 'Schlechter'} als im ${monthName(first.date)}: ${run ? `${Math.round(Math.abs(change))} s/km ${change > 0 ? 'schneller' : 'langsamer'}` : `${signedW(change)} W`} bei gleichem Puls.`}
        </b>
      </p>
      <p className="hint">Linie = Schnitt der letzten 6 Wochen, höher ist besser. Nur gleichmässige {run ? 'flache Läufe' : 'Fahrten mit Leistungsmesser'}, keine Intervalle. Einzelne Ausreisser kommen oft von Hitze, Gelände oder Müdigkeit.</p>
    </section>
  )
}
const monthName = (d: string) => monthLabel(d.slice(0, 7)).split(' ')[0]
const signedW = (n: number) => `${n > 0 ? '+' : '−'}${Math.abs(Math.round(n))}`

const KINDS: Record<BestKind, { title: string; head: string; rows: [number, string][]; fmt: (v: number, k: number) => string; hint: string }> = {
  bestRun: {
    title: 'Bestzeiten',
    head: 'Strecke',
    rows: [[1000, '1 km'], [5000, '5 km'], [10000, '10 km']],
    fmt: (v, k) => `${clock(v)} (${pace(v / (k / 1000))})`,
    hint: 'Schnellste Abschnitte aus allen Läufen, in Klammern die Pace pro km.',
  },
  bestW: {
    title: 'Beste Leistung',
    head: 'Dauer',
    rows: [[5, '5 s'], [60, '1 min'], [300, '5 min'], [1200, '20 min'], [3600, '1 h']],
    fmt: (v) => `${v} W`,
    hint: 'Nur Fahrten mit Leistungsmesser. FTP geschätzt = 95 % der besten 20 Minuten, nur aussagekräftig nach einer harten Fahrt.',
  },
  bestClimb: {
    title: 'Aufstiegstempo',
    head: 'Dauer',
    rows: [[1800, '30 min'], [3600, '1 h']],
    fmt: (v, k) => `${Math.round((v / k) * 3600)} hm/h`,
    hint: 'Bester Aufstieg am Stück aus der Höhenkurve. Bahnfahrten zählen nicht. Schnee, Gepäck und Höhe machen viel aus.',
  },
}

/** Bestwerte der letzten 90 Tage gegen das ganze Jahr. */
export function BestTable({ list, kind, config }: { list: Session[]; kind: BestKind; config: AppConfig }) {
  const k = KINDS[kind]
  const t = today()
  const recent = bests(list, kind, addDays(t, -90))
  const year = bests(list, kind, addDays(t, -365))
  if (!year.size) return null
  const cell = (b: Best | undefined, key: number) =>
    b ? (
      <button className="link" onClick={() => go(`s/${encodeURIComponent(b.s.id)}`)}>
        {k.fmt(b.value, key)}
        <small>{shortDate(b.s.date)}</small>
      </button>
    ) : (
      '–'
    )
  const w20 = kind === 'bestW' ? [recent.get(1200), year.get(1200)] : []
  const ftp = (b?: Best) => (b ? `${ftpOf(b.value)} W${config.bodyKg ? ` (${(ftpOf(b.value) / config.bodyKg).toFixed(1).replace('.', ',')} W/kg)` : ''}` : '–')
  return (
    <section>
      <h3>{k.title}</h3>
      <table className="results bests">
        <thead>
          <tr>
            <th>{k.head}</th>
            <th>90 Tage</th>
            <th>365 Tage</th>
          </tr>
        </thead>
        <tbody>
          {k.rows
            .filter(([key]) => year.has(key))
            .map(([key, label]) => (
              <tr key={key}>
                <td>{label}</td>
                <td>{cell(recent.get(key), key)}</td>
                <td>{cell(year.get(key), key)}</td>
              </tr>
            ))}
          {w20[1] && (
            <tr>
              <td>FTP geschätzt</td>
              <td>{ftp(w20[0])}</td>
              <td>{ftp(w20[1])}</td>
            </tr>
          )}
        </tbody>
      </table>
      <p className="hint">{k.hint}</p>
    </section>
  )
}
