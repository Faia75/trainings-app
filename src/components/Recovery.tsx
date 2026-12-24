import { useState } from 'react'
import { addDays, fmtDuration, shortDate, today } from '../lib/dates'
import { HEALTH_LOAD, mean, mergeHealth, sleepGrade, type HealthDay } from '../lib/health'
import { useStore } from '../lib/store'
import { DateLines, StackedBars } from './Charts'

const RANGES = [7, 30, HEALTH_LOAD]
const SLEEP = [
  { key: 'g1', label: 'gut (ab 7 h)', color: '#22c55e' },
  { key: 'g2', label: 'mittel (ab 6 h)', color: '#fbbf24' },
  { key: 'g3', label: 'zu kurz', color: '#ef4444' },
]

/** Verlauf von Schlaf, Ruhepuls und HRV, von der Uhr oder von Hand eingetragen. */
export function Recovery() {
  const { health, checks } = useStore()
  const [n, setN] = useState(30)
  const all = mergeHealth(health, checks)
  const t = today()
  const days = Array.from({ length: n }, (_, i) => addDays(t, i - n + 1))
  const pts = (k: keyof HealthDay) => days.flatMap((date) => (all[date]?.[k] ? [{ date, value: all[date][k]! }] : []))
  const sleep = pts('sleepMin')
  const line = (title: string, k: 'restHr' | 'hrv', unit: string, color: string) => {
    const p = pts(k)
    return (
      <>
        <h4>
          {title} {p.length > 0 && <span className="muted">Ø {Math.round(mean(p)!)} {unit}</span>}
        </h4>
        {p.length ? <DateLines series={[{ key: k, label: title, color, points: p }]} unit={unit} digits={0} /> : <p className="muted">Noch keine Werte in diesem Zeitraum.</p>}
      </>
    )
  }
  return (
    <section className="recovery">
      <h3>Schlaf und Erholung</h3>
      <div className="seg">
        {RANGES.map((r) => (
          <button key={r} className={n === r ? 'on' : ''} aria-pressed={n === r} onClick={() => setN(r)}>
            {r} Tage
          </button>
        ))}
      </div>
      <h4>Schlaf {sleep.length > 0 && <span className="muted">Ø {fmtDuration(Math.round(mean(sleep)!))}</span>}</h4>
      {sleep.length ? (
        <StackedBars rows={days.map((d) => ({ label: shortDate(d), values: all[d]?.sleepMin ? { [`g${sleepGrade(all[d].sleepMin!)}`]: all[d].sleepMin! } : ({} as Record<string, number>) }))} series={SLEEP} />
      ) : (
        <p className="muted">Noch keine Werte in diesem Zeitraum.</p>
      )}
      {line('Ruhepuls', 'restHr', 'bpm', '#f472b6')}
      {line('HRV', 'hrv', 'ms', '#60a5fa')}
      <p className="hint">Werte von der Uhr oder von Hand aus dem Tages-Check (Sonst etwas?). Der Schlaf zählt zu dem Tag, an dem du aufwachst.</p>
    </section>
  )
}
