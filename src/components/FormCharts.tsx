import { ink } from '../lib/theme'
import { useMemo, useState } from 'react'
import { addDays, dayLabel, shortDate, today } from '../lib/dates'
import { forecastDays, formCurve, formLabel, weekLoads, type FormLabel } from '../lib/form'
import type { AppConfig, Session } from '../lib/types'

const FIT = ink('#60a5fa')
const FAT = ink('#f472b6')
const BAR = ink('#38bdf8')
const STATE: Record<FormLabel, { label: string; text: string }> = {
  fresh: { label: 'Frisch', text: 'Gut für einen Test, ein Projekt oder einen grossen Tag.' },
  even: { label: 'Ausgeglichen', text: 'Du hältst dein Niveau.' },
  load: { label: 'Im Aufbau', text: 'Du trainierst mehr, als du gewohnt bist. Das ist der normale Trainingsreiz.' },
  back: { label: 'Wieder mehr', text: 'Du trainierst mehr als zuletzt, die Fitness liegt aber noch unter dem Stand vor 4 Wochen. Steigere langsam.' },
  low: { label: 'Tiefes Niveau', text: 'Bei so wenig Last sagt das Verhältnis zur Ermüdung wenig aus. Regelmässig und locker aufbauen.' },
  restart: { label: 'Wiedereinstieg', text: 'Die Fitness liegt deutlich unter dem Stand vor 12 Wochen. Zuerst Umfang langsam steigern, dann Intensität.' },
  deep: { label: 'Stark ermüdet', text: 'Plane 1 bis 3 lockere Tage ein, bevor du wieder hart trainierst.' },
}
const signed = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(Math.round(v))}`

/** Fitness und Ermüdung als Linien, rechts von heute die Vorschau aus dem Plan. */
export function FormSection({ sessions, config, days, ahead: want = 14, free }: { sessions: Session[]; config: AppConfig; days: number; ahead?: number; free?: string[] }) {
  const t = today()
  const ahead = forecastDays(t, want, free)
  // 12 Wochen mehr rechnen als gezeigt: so lässt sich jeder Tag mit früher vergleichen
  const all = useMemo(() => formCurve(sessions, config, addDays(t, -days - 84), t, ahead), [sessions, config, days, t, ahead])
  const rows = useMemo(() => all.filter((r) => r.date >= addDays(t, -days)), [all, t, days])
  const [sel, setSel] = useState<number | null>(null)
  if (rows.length < 14) return <p className="muted">Noch zu wenig Einheiten für einen Verlauf.</p>
  const W = 340
  const H = 170
  const pad = { l: 30, r: 8, t: 12, b: 20 }
  const max = Math.max(10, ...rows.map((r) => Math.max(r.fitness, r.fatigue))) * 1.05
  const x = (i: number) => pad.l + (i / (rows.length - 1)) * (W - pad.l - pad.r)
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / max)
  const now = rows.findIndex((r) => r.date === t)
  const path = (k: 'fitness' | 'fatigue', a: number, b: number) => rows.slice(a, b + 1).map((r, i) => `${i ? 'L' : 'M'}${x(a + i).toFixed(1)},${y(r[k]).toFixed(1)}`).join(' ')
  const i0 = sel !== null && sel < rows.length ? sel : now
  const r = rows[i0]
  const { label, d28, d84 } = formLabel(all, all.length - rows.length + i0)
  const st = STATE[label]
  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    const b = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - b.left) / b.width) * W
    setSel(Math.max(0, Math.min(rows.length - 1, Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (rows.length - 1)))))
  }
  const plannedLoad = rows.some((q) => q.planned) && sessions.some((s) => s.status === 'planned' && s.date > t && s.date <= addDays(t, ahead))
  return (
    <>
      <div className="trk-kpis">
        <div>
          <b>{Math.round(r.fitness)}</b>
          <span>Fitness</span>
        </div>
        <div>
          <b>{Math.round(r.fatigue)}</b>
          <span>Ermüdung</span>
        </div>
        <div>
          <b>{signed(r.form)}</b>
          <span>Form</span>
        </div>
      </div>
      <p className="form-state">
        <b>
          {i0 === now ? 'Heute' : dayLabel(r.date)}: {st.label}.
        </b>{' '}
        {st.text}
        {d28 !== undefined && ` Fitness ${signed(d28)} in 4 Wochen${d84 !== undefined ? `, ${signed(d84)} in 12 Wochen` : ''}.`}
      </p>
      <div className="chart">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Fitness ${Math.round(rows[now].fitness)}, Ermüdung ${Math.round(rows[now].fatigue)}`} className="scrub" onPointerDown={pick} onPointerMove={(e) => (e.buttons || e.pointerType === 'mouse') && pick(e)} onPointerLeave={(e) => e.pointerType === 'mouse' && setSel(null)}>
          {[0, 0.5, 1].map((f) => (
            <g key={f}>
              <line x1={pad.l} x2={W - pad.r} y1={y(f * max)} y2={y(f * max)} className="grid" />
              <text x={pad.l - 4} y={y(f * max) + 3} className="axis" textAnchor="end">
                {Math.round(f * max)}
              </text>
            </g>
          ))}
          <rect x={x(now)} y={pad.t} width={W - pad.r - x(now)} height={H - pad.t - pad.b} fill="var(--card2)" opacity={0.6} />
          {(['fatigue', 'fitness'] as const).map((k) => (
            <g key={k} fill="none" stroke={k === 'fitness' ? FIT : FAT} strokeWidth={2} strokeLinejoin="round">
              <path d={path(k, 0, now)} />
              <path d={path(k, now, rows.length - 1)} strokeDasharray="4 3" />
            </g>
          ))}
          <line x1={x(i0)} x2={x(i0)} y1={pad.t} y2={H - pad.b} stroke="var(--muted)" strokeWidth={1} />
          <circle cx={x(i0)} cy={y(r.fatigue)} r={4} fill={FAT} stroke="var(--bg)" strokeWidth={2} />
          <circle cx={x(i0)} cy={y(r.fitness)} r={4} fill={FIT} stroke="var(--bg)" strokeWidth={2} />
          <text x={pad.l} y={H - 6} className="axis">
            {shortDate(rows[0].date)}
          </text>
          <text x={x(now)} y={H - 6} className="axis on" textAnchor={ahead > 1 ? 'middle' : 'end'}>
            heute
          </text>
          {ahead > 3 && days < 200 && (
            <text x={W - pad.r} y={H - 6} className="axis" textAnchor="end">
              {shortDate(rows[rows.length - 1].date)}
            </text>
          )}
        </svg>
        <div className="legend">
          <span>
            <i style={{ background: FIT }} />
            Fitness (6 Wochen)
          </span>
          <span>
            <i style={{ background: FAT }} />
            Ermüdung (7 Tage)
          </span>
          {ahead > 0 && <span>gestrichelt: {plannedLoad ? 'so geht es mit deinem Plan weiter' : 'ohne Training, noch nichts geplant'}</span>}
        </div>
      </div>
      {ahead < want && <p className="hint">Freie Woche: Keine Vorschau, die App wertet nur aus, was von der Uhr kommt.</p>}
      <p className="hint">Form = Fitness minus Ermüdung. 100 Punkte entsprechen etwa einer Stunde an der Schwelle. Das ist ein Rechenmodell: Schlaf, Schmerz und Gefühl gehen vor.</p>
    </>
  )
}

/** Last pro Woche: gemacht, noch geplant und der übliche Bereich. */
export function WeekLoadSection({ sessions, config, back = 8, ahead = 2, free = [] }: { sessions: Session[]; config: AppConfig; back?: number; ahead?: number; free?: string[] }) {
  const t = today()
  const rows = useMemo(() => weekLoads(sessions, config, t, back, ahead), [sessions, config, t, back, ahead])
  const [sel, setSel] = useState<number | null>(null)
  const W = 340
  const H = 170
  const pad = { l: 34, r: 6, t: 10, b: 20 }
  const max = Math.max(50, ...rows.map((r) => Math.max(r.done + r.planned, r.usual * 1.2))) * 1.05
  const bw = (W - pad.l - pad.r) / rows.length
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / max)
  const i0 = sel ?? back
  const r = rows[i0]
  const total = r.done + r.planned
  const diff = r.usual > 0 ? Math.round((total / r.usual - 1) * 100) : null
  const name = i0 === back ? (r.planned ? 'Diese Woche mit Plan' : 'Diese Woche bisher') : i0 === back + 1 ? 'Nächste Woche' : `Woche ab ${shortDate(r.week)}`
  const isFree = free.includes(r.week) && i0 >= back
  const note = isFree
    ? 'Freie Woche: Es zählt, was von der Uhr kommt.'
    : diff === null || !total ? '' : diff > 30 ? 'Deutlich mehr als gewohnt: Verteile die Last oder streich eine harte Einheit.' : diff > 10 ? 'Etwas mehr als gewohnt, passt für eine Aufbauwoche.' : diff >= -20 ? 'Im gewohnten Bereich.' : i0 >= back ? '' : 'Weniger als gewohnt, gut als Entlastung.'
  return (
    <>
      <div className="chart">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Last pro Woche">
          <defs>
            <pattern id="plan-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="5" height="5" fill={BAR} opacity={0.18} />
              <rect width="2" height="5" fill={BAR} opacity={0.75} />
            </pattern>
          </defs>
          {[0, 0.5, 1].map((f) => (
            <g key={f}>
              <line x1={pad.l} x2={W - pad.r} y1={y(f * max)} y2={y(f * max)} className="grid" />
              <text x={pad.l - 4} y={y(f * max) + 3} className="axis" textAnchor="end">
                {Math.round(f * max)}
              </text>
            </g>
          ))}
          {rows.map((w, i) => {
            const x = pad.l + i * bw
            const base = y(0)
            const h1 = base - y(w.done)
            const h2 = base - y(w.planned)
            return (
              <g key={w.week} className="bar-hit" opacity={i === i0 ? 1 : 0.6} onClick={() => setSel(i)}>
                <rect x={x} y={pad.t} width={bw} height={H - pad.t - pad.b} fill="transparent" />
                {w.usual > 0 && <rect x={x + 1} width={bw - 2} y={y(w.usual * 1.2)} height={y(w.usual * 0.8) - y(w.usual * 1.2)} fill="var(--muted)" opacity={0.25} />}
                {h1 > 0 && <rect x={x + bw * 0.2} width={bw * 0.6} y={base - h1} height={h1} rx={2} fill={BAR} />}
                {h2 > 0 && <rect x={x + bw * 0.2} width={bw * 0.6} y={base - h1 - h2 - (h1 > 0 ? 2 : 0)} height={h2} rx={2} fill="url(#plan-hatch)" />}
                {(i % 2 === back % 2 || i === i0) && (
                  <text x={x + bw / 2} y={H - 6} className={`axis ${i === i0 ? 'on' : ''}`} textAnchor="middle">
                    {shortDate(w.week)}
                  </text>
                )}
              </g>
            )
          })}
        </svg>
        <div className="legend">
          <span>
            <i style={{ background: BAR }} />
            gemacht
          </span>
          <span>
            <i className="hatch" />
            geplant
          </span>
          <span>
            <i style={{ background: '#94a3b8', opacity: 0.4 }} />
            üblich (±20 %)
          </span>
        </div>
      </div>
      <p className="form-state">
        <b>
          {name}: {total ? `${Math.round(total)} Punkte${diff !== null ? ` (${signed(diff)} %)` : ''}` : isFree ? 'noch nichts erfasst' : 'nichts erfasst oder geplant'}.
        </b>{' '}
        {r.done > 0 && r.planned > 0 && `${Math.round(r.done)} gemacht, ${Math.round(r.planned)} noch geplant. `}
        {note}
      </p>
      <p className="hint">Üblich = Schnitt der vier Wochen davor. Woche antippen für die Zahlen.</p>
    </>
  )
}
