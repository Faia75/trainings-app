import { useState } from 'react'
import { addDays, fmtDuration, shortDate, today } from '../lib/dates'
import { HEALTH_LOAD, SLEEP_GRADES, mean, mergeHealth, sleepGrade, type HealthDay } from '../lib/health'
import { useStore } from '../lib/store'
import { DateLines, StackedBars } from './Charts'

const RANGES = [7, 30, HEALTH_LOAD]

export function DayRange({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <div className="seg" role="group" aria-label="Zeitraum">
      {RANGES.map((r) => (
        <button key={r} className={value === r ? 'on' : ''} aria-pressed={value === r} onClick={() => onChange(r)}>
          {r} Tage
        </button>
      ))}
    </div>
  )
}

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
      <DayRange value={n} onChange={setN} />
      <h4>Schlaf {sleep.length > 0 && <span className="muted">Ø {fmtDuration(Math.round(mean(sleep)!))}</span>}</h4>
      {sleep.length ? (
        <StackedBars rows={days.map((d) => ({ label: shortDate(d), values: all[d]?.sleepMin ? { [`g${sleepGrade(all[d].sleepMin!)}`]: all[d].sleepMin! } : ({} as Record<string, number>) }))} series={SLEEP_GRADES} />
      ) : (
        <p className="muted">Noch keine Werte in diesem Zeitraum.</p>
      )}
      {line('Ruhepuls', 'restHr', 'bpm', '#f472b6')}
      {line('HRV', 'hrv', 'ms', '#60a5fa')}
      <p className="hint">Werte von der Uhr oder von Hand aus dem Tages-Check (Sonst etwas?). Der Schlaf zählt zu dem Tag, an dem du aufwachst.</p>
    </section>
  )
}
